import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabaseServer';
import { isStaffAuthenticated } from '@/lib/staffAuth';
import { GemCertificate } from '@/lib/gemData';

interface DbCertificateRow {
  report_number: string;
  payload: GemCertificate;
}

function sanitizeCertificateForPublic(cert: GemCertificate): GemCertificate {
  return {
    reportNumber: cert.reportNumber,
    issueDate: cert.issueDate,
    itemDescription: cert.itemDescription,
    stoneType: cert.stoneType,
    species: cert.species,
    variety: cert.variety,
    shapeAndCut: cert.shapeAndCut,
    weight: cert.weight,
    dimensions: cert.dimensions,
    color: cert.color,
    transparency: cert.transparency,
    treatment: cert.treatment,
    treatmentDetails: cert.treatmentDetails,
    origin: cert.origin || cert.originOpinion,
    originOpinion: cert.origin || cert.originOpinion,
    refractiveIndex: cert.refractiveIndex,
    birefringence: cert.birefringence,
    opticCharacter: cert.opticCharacter,
    specificGravity: cert.specificGravity,
    fluorescence: cert.fluorescence,
    microscopicObservations: cert.microscopicObservations,
    comments: cert.comments,
    imageUrl: cert.imageUrl,
    incandescentImageUrl: cert.incandescentImageUrl,
    microscopeImageUrl: cert.microscopeImageUrl,
    showMicroscopeOnReport: cert.showMicroscopeOnReport,
    gemologistName: cert.gemologistName,
    gemologistTitle: cert.gemologistTitle,
    secondGemologistName: cert.secondGemologistName,
    secondGemologistTitle: cert.secondGemologistTitle,
    pvcBigTitle: cert.pvcBigTitle,
    securityHash: cert.securityHash,
    status: cert.status,
  };
}

export async function GET(req: NextRequest) {
  const reportNumber = req.nextUrl.searchParams.get('reportNumber')?.trim();
  const isStaff = await isStaffAuthenticated();
  const formatCert = (cert: GemCertificate) =>
    isStaff ? cert : sanitizeCertificateForPublic(cert);
  const supabase = getSupabaseAdmin();

  if (!isStaff && !reportNumber) return NextResponse.json({ error: 'Report number required.' }, { status: 400 });
  if (!supabase || !isSupabaseConfigured()) return NextResponse.json({ error: 'Registry temporarily unavailable.' }, { status: 503 });

  try {
    if (reportNumber) {
      const { data, error } = await supabase
        .from('certificates')
        .select('report_number, payload')
        .eq('report_number', reportNumber.toUpperCase())
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      if (data && (isStaff || (data as DbCertificateRow).payload.status === 'Issued')) {
        return NextResponse.json({
          source: 'supabase',
          certificate: formatCert((data as DbCertificateRow).payload),
        });
      }

      return NextResponse.json({ source: 'supabase', certificate: null });
    }

    const { data, error } = await supabase
      .from('certificates')
      .select('report_number, payload')
      .order('updated_at', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const dbCerts = (data as DbCertificateRow[]).map((r) => formatCert(r.payload));
    return NextResponse.json({
      source: 'supabase',
      certificates: dbCerts,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Database query failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: 'Staff authentication required.' },
      { status: 401 }
    );
  }

  try {
    const cert = (await req.json()) as GemCertificate;
    if (!cert?.reportNumber || !cert?.species || !cert?.variety) {
      return NextResponse.json(
        { error: 'reportNumber, species, and variety are required.' },
        { status: 400 }
      );
    }

    const normalized: GemCertificate = {
      ...cert,
      reportNumber: cert.reportNumber.trim().toUpperCase(),
    };

    const supabase = getSupabaseAdmin();
    if (!supabase || !isSupabaseConfigured()) {
      return NextResponse.json({ error: 'Registry temporarily unavailable.' }, { status: 503 });
    }

    const { error } = await supabase.from('certificates').upsert(
      {
        report_number: normalized.reportNumber,
        issue_date: normalized.issueDate,
        stone_type: normalized.stoneType || 'Natural',
        species: normalized.species,
        variety: normalized.variety,
        security_hash: normalized.securityHash || `WTC-AUTH-${normalized.reportNumber}`,
        payload: normalized,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'report_number' }
    );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Automatically link matching lab_jobs record (WTC-YY-NNNN -> JOB-YY-NNNN) and promote Received -> Screened
    if (/^WTC-\d{2}-\d+$/i.test(normalized.reportNumber)) {
      const derivedJobNo = normalized.reportNumber.replace(/^WTC-/i, 'JOB-');
      const { data: matchingJob } = await supabase
        .from('lab_jobs')
        .select('job_number, status, report_number')
        .eq('job_number', derivedJobNo)
        .maybeSingle();

      if (matchingJob) {
        const jobPatch: Record<string, unknown> = {
          report_number: normalized.reportNumber,
        };
        if (matchingJob.status === 'Received') {
          jobPatch.status = 'Screened';
          jobPatch.screened_at = new Date().toISOString();
        }
        await supabase
          .from('lab_jobs')
          .update(jobPatch)
          .eq('job_number', derivedJobNo);
      }
    }

    return NextResponse.json({
      success: true,
      source: 'supabase',
      certificate: normalized,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to save certificate';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const authed = await isStaffAuthenticated();
  if (!authed) {
    return NextResponse.json(
      { error: 'Staff authentication required.' },
      { status: 401 }
    );
  }

  const reportNumber = req.nextUrl.searchParams.get('reportNumber')?.trim();
  if (!reportNumber) {
    return NextResponse.json(
      { error: 'reportNumber query parameter is required.' },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase || !isSupabaseConfigured()) {
    return NextResponse.json({ error: 'Registry temporarily unavailable.' }, { status: 503 });
  }

  const { error } = await supabase
    .from('certificates')
    .delete()
    .ilike('report_number', reportNumber);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, source: 'supabase' });
}
