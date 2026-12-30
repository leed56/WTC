'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { GemCertificate, LAB_CONTACT_INFO, getPublicVerifyUrl } from '@/lib/gemData';
import { generatePvcQrDataUrl } from '@/lib/certificateStore';
import { DEFAULT_STUDIO_CERT, type StudioCertificate } from '@/lib/reportTypes';
import {
  renderPvcFrontSvg,
  renderPvcBackSvg,
  renderBookletInsideSvg,
  renderBookletOutsideSvg,
} from '@/lib/renderReportSvg';
import {
  Printer,
  Share2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  ShieldAlert,
  ArrowLeft,
  Check,
  CreditCard,
  FileText,
  Shield,
} from 'lucide-react';

interface Props {
  cert: GemCertificate;
  showBackToSearch?: boolean;
}

export type ReportFormat = 'pvc' | 'a4' | 'digital';

function toStudioCert(cert: GemCertificate): StudioCertificate {
  return {
    ...DEFAULT_STUDIO_CERT,
    reportNumber: cert.reportNumber,
    issueDate: cert.issueDate,
    itemDescription: cert.itemDescription || 'Single Loose Stone',
    stoneType: cert.stoneType || 'Natural',
    species: cert.species,
    variety: cert.variety,
    shapeAndCut: cert.shapeAndCut,
    weight: cert.weight,
    dimensions: cert.dimensions,
    color: cert.color,
    transparency: cert.transparency,
    origin: (cert.origin || cert.originOpinion || '').trim(),
    treatment: cert.treatment || '-',
    refractiveIndex: cert.refractiveIndex || '',
    specificGravity: cert.specificGravity || '',
    opticCharacter: cert.opticCharacter || '',
    fluorescence: cert.fluorescence || '',
    microscopicObservations: cert.microscopicObservations || '',
    comments: cert.comments || '',
    imageUrl: cert.imageUrl || '',
    incandescentImageUrl: cert.incandescentImageUrl || '',
    gemologistName: cert.gemologistName || 'Sangeeth Fernando',
    gemologistTitle: cert.gemologistTitle || 'Gemmologist (UOM)',
    secondGemologistName: cert.secondGemologistName || 'S. Wijekoon',
    secondGemologistTitle: cert.secondGemologistTitle || 'BSc.(special) in Mineral Resources and Technology (UWU), Gemology (GJRTI)',
    pvcBigTitle: cert.pvcBigTitle || cert.variety || '',
    securityHash: cert.securityHash || `WTC-AUTH-${cert.reportNumber}`,
    status: 'Issued',
  };
}

export default function CertificateViewer({ cert, showBackToSearch = true }: Props) {
  const [selectedFormat, setSelectedFormat] = useState<ReportFormat>('pvc');
  const [showBackSide, setShowBackSide] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const studioCert = useMemo(() => toStudioCert(cert), [cert]);
  const showQrOnWeb = cert.reportNumber.trim().toUpperCase() === 'WTC-26-0151';

  useEffect(() => {
    if (!showQrOnWeb) {
      setQrCodeUrl('');
      return;
    }
    const verifyUrl = getPublicVerifyUrl(cert.reportNumber);
    generatePvcQrDataUrl(verifyUrl).then((url) => {
      setQrCodeUrl(url);
    });
  }, [cert.reportNumber, showQrOnWeb]);

  const pvcFrontSvg = useMemo(() => renderPvcFrontSvg(studioCert, showQrOnWeb && qrCodeUrl ? qrCodeUrl : undefined), [studioCert, showQrOnWeb, qrCodeUrl]);
  const pvcBackSvg = useMemo(() => renderPvcBackSvg(studioCert), [studioCert]);
  const bookletInsideSvg = useMemo(() => renderBookletInsideSvg(studioCert, showQrOnWeb && qrCodeUrl ? qrCodeUrl : undefined), [studioCert, showQrOnWeb, qrCodeUrl]);
  const bookletOutsideSvg = useMemo(() => renderBookletOutsideSvg(studioCert), [studioCert]);

  const originText = (cert.origin || cert.originOpinion || '').trim();
  const treatmentText = (cert.treatment || '').trim();
  const hasRealTreatment = Boolean(treatmentText && treatmentText !== '-' && treatmentText !== '—');
  const commentsText = (cert.comments || '').trim();
  const hasRealComments = Boolean(commentsText && commentsText !== '-' && commentsText !== '—');

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleCopyLink = () => {
    if (typeof window !== 'undefined') {
      const url = getPublicVerifyUrl(cert.reportNumber);
      navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const getTreatmentBadge = (compact = false) => {
    const combinedNote = `${hasRealTreatment ? treatmentText : ''} ${hasRealComments ? commentsText : ''}`.trim();
    const isUnheatedNote = /no indications?|no evidence|unheated/i.test(combinedNote);
    const isHeatedNote = /indications? of heating|\(heated\)|\bheated\b/i.test(combinedNote) && !isUnheatedNote;

    if (cert.stoneType === 'Synthetic') {
      return (
        <span className={`inline-flex items-center gap-1 rounded-full font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30 ${compact ? 'text-[10px] px-2 py-0.5' : 'text-xs px-3 py-1'}`}>
          <Sparkles className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          <span>Synthetic / Lab-Grown</span>
        </span>
      );
    }
    if (isHeatedNote || cert.stoneType === 'Heated') {
      return (
        <span className={`inline-flex items-center gap-1 rounded-full font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 ${compact ? 'text-[10px] px-2 py-0.5' : 'text-xs px-3 py-1'}`}>
          <AlertTriangle className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          <span>Natural &bull; Heated</span>
        </span>
      );
    }
    if (isUnheatedNote) {
      return (
        <span className={`inline-flex items-center gap-1 rounded-full font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 ${compact ? 'text-[10px] px-2 py-0.5' : 'text-xs px-3 py-1'}`}>
          <CheckCircle2 className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          <span>Natural &bull; Unheated</span>
        </span>
      );
    }
    if (cert.stoneType === 'Treated') {
      return (
        <span className={`inline-flex items-center gap-1 rounded-full font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30 ${compact ? 'text-[10px] px-2 py-0.5' : 'text-xs px-3 py-1'}`}>
          <ShieldAlert className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
          <span>Treated / Clarity Enhanced</span>
        </span>
      );
    }
    return (
      <span className={`inline-flex items-center gap-1 rounded-full font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 ${compact ? 'text-[10px] px-2 py-0.5' : 'text-xs px-3 py-1'}`}>
        <CheckCircle2 className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
        <span>Verified Natural Gemstone</span>
      </span>
    );
  };

  return (
    <div className="w-full max-w-4xl mx-auto">
      {/* Authenticated Banner + Controls */}
      <div className="no-print space-y-4 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-900/90 border border-emerald-500/40 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            {showBackToSearch && (
              <Link
                href="/verify"
                className="flex items-center gap-1.5 text-slate-300 hover:text-amber-400 font-medium transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Search Another</span>
              </Link>
            )}
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-mono font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>AUTHENTICATED: {cert.reportNumber}</span>
            </div>
            {getTreatmentBadge(true)}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyLink}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition text-xs font-medium"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{copied ? 'Link Copied!' : 'Share'}</span>
            </button>

            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition active:scale-95"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Exact Report Format Switcher */}
        <div className="p-2 rounded-xl bg-slate-900/95 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 shadow-lg">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => {
                setSelectedFormat('pvc');
                setShowBackSide(false);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-mono font-semibold transition ${
                selectedFormat === 'pvc'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-md'
                  : 'bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <CreditCard className="w-4 h-4" />
              <span>Exact PVC Card Report</span>
            </button>

            <button
              onClick={() => {
                setSelectedFormat('a4');
                setShowBackSide(false);
              }}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-mono font-semibold transition ${
                selectedFormat === 'a4'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-md'
                  : 'bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>Exact Foldable Detailed Report</span>
            </button>

            <button
              onClick={() => setSelectedFormat('digital')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-mono font-semibold transition ${
                selectedFormat === 'digital'
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow-md'
                  : 'bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Shield className="w-4 h-4" />
              <span>Mobile Summary</span>
            </button>
          </div>

          {selectedFormat !== 'digital' && (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setShowBackSide(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition ${
                  !showBackSide ? 'bg-slate-100 text-slate-950' : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {selectedFormat === 'a4' ? 'Inside Spread' : 'Front Side'}
              </button>
              <button
                onClick={() => setShowBackSide(true)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition ${
                  showBackSide ? 'bg-slate-100 text-slate-950' : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {selectedFormat === 'a4' ? 'Outside Cover' : 'Back Side'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================
          EXACT PVC CARD REPORT (1:1 IDENTICAL TO STUDIO OUTPUT)
          ======================================================== */}
      {selectedFormat === 'pvc' && (
        <div className="report-print-target flex flex-col items-center gap-5">
          <div
            className="w-full max-w-[780px] rounded-2xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.65)] border border-amber-500/40 bg-white [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
            dangerouslySetInnerHTML={{ __html: showBackSide ? pvcBackSvg : pvcFrontSvg }}
          />
          <p className="no-print text-xs text-slate-400 font-mono text-center">
            Official 1:1 Digital Replica of WTC Gem Lab PVC Card Report &bull; Tap &ldquo;Back Side&rdquo; for Gemologist Signature &amp; Report Conditions
          </p>
        </div>
      )}

      {/* ========================================================
          EXACT FOLDABLE A4 DETAILED BOOKLET (1:1 IDENTICAL TO STUDIO)
          ======================================================== */}
      {selectedFormat === 'a4' && (
        <div className="report-print-target flex flex-col items-center gap-5">
          <div
            className="w-full max-w-[960px] rounded-xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.65)] border border-amber-500/40 bg-white [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
            dangerouslySetInnerHTML={{ __html: showBackSide ? bookletOutsideSvg : bookletInsideSvg }}
          />
          <p className="no-print text-xs text-slate-400 font-mono text-center">
            Official 1:1 Digital Replica of WTC Gem Lab Foldable A4 Detailed Certificate &bull; Tap &ldquo;Outside Cover&rdquo; to view Front &amp; Back Covers
          </p>
        </div>
      )}

      {/* ========================================================
          MOBILE-FRIENDLY SUMMARY VIEW (1:1 EXACT FIELDS, NO EXTRA DEFAULTS)
          ======================================================== */}
      {selectedFormat === 'digital' && (
        <div className="report-print-target rounded-2xl bg-gradient-to-b from-[#0B132B] via-[#091024] to-[#060B18] border-2 border-amber-500/40 p-6 sm:p-10 text-white shadow-2xl relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-8 border-b border-slate-800">
            <div className="flex items-center gap-4">
              <img
                src="/brand/wtc_crest.png"
                alt="WTC Gem Lab Crest"
                className="h-14 w-auto object-contain drop-shadow-[0_2px_10px_rgba(217,175,90,0.4)] shrink-0"
              />
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs sm:text-sm font-cinzel font-bold tracking-[0.25em] text-amber-400 uppercase">
                    WTC
                  </span>
                  <span className="text-xl sm:text-2xl font-cinzel font-black tracking-wider text-white">
                    GEM LAB
                  </span>
                </div>
                <div className="text-[9px] font-mono tracking-[0.25em] text-slate-400 uppercase">
                  OFFICIAL DIGITAL VERIFICATION RECORD
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:items-end gap-1.5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 text-xs font-mono font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>AUTHENTICATED IN REGISTRY</span>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                Report ID: <strong className="text-amber-300">{cert.reportNumber}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400 block mb-1">
                  Laboratory Report Number
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-2xl sm:text-3xl font-mono font-extrabold text-white tracking-tight">
                    {cert.reportNumber}
                  </h2>
                  {getTreatmentBadge()}
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/90 border border-slate-800 divide-y divide-slate-800/80 text-xs sm:text-sm font-sans">
                <div className="grid grid-cols-12 p-3.5">
                  <span className="col-span-5 text-slate-400 font-medium">Date of Issue</span>
                  <span className="col-span-7 font-mono text-white font-semibold">{cert.issueDate}</span>
                </div>
                <div className="grid grid-cols-12 p-3.5">
                  <span className="col-span-5 text-slate-400 font-medium">Species</span>
                  <span className="col-span-7 text-white font-bold">{cert.species}</span>
                </div>
                <div className="grid grid-cols-12 p-3.5 bg-amber-500/5">
                  <span className="col-span-5 text-amber-300 font-medium">Variety</span>
                  <span className="col-span-7 text-amber-300 font-bold text-base">{cert.variety}</span>
                </div>
                <div className="grid grid-cols-12 p-3.5">
                  <span className="col-span-5 text-slate-400 font-medium">Carat Weight</span>
                  <span className="col-span-7 font-mono text-white font-bold">{cert.weight}</span>
                </div>
                <div className="grid grid-cols-12 p-3.5">
                  <span className="col-span-5 text-slate-400 font-medium">Shape &amp; Cut</span>
                  <span className="col-span-7 text-slate-200">{cert.shapeAndCut}</span>
                </div>
                <div className="grid grid-cols-12 p-3.5">
                  <span className="col-span-5 text-slate-400 font-medium">Measurements</span>
                  <span className="col-span-7 font-mono text-slate-200">{cert.dimensions}</span>
                </div>
                <div className="grid grid-cols-12 p-3.5">
                  <span className="col-span-5 text-slate-400 font-medium">Color</span>
                  <span className="col-span-7 text-white font-semibold">{cert.color}</span>
                </div>
                <div className="grid grid-cols-12 p-3.5">
                  <span className="col-span-5 text-slate-400 font-medium">Transparency</span>
                  <span className="col-span-7 text-slate-200">{cert.transparency}</span>
                </div>
                {originText && (
                  <div className="grid grid-cols-12 p-3.5">
                    <span className="col-span-5 text-slate-400 font-medium">Origin</span>
                    <span className="col-span-7 text-amber-300 font-semibold">{originText}</span>
                  </div>
                )}
                {hasRealComments && (
                  <div className="grid grid-cols-12 p-3.5 bg-amber-500/5">
                    <span className="col-span-5 text-slate-300 font-medium">Comments</span>
                    <span className="col-span-7 font-semibold text-white">{commentsText}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-5">
              {cert.imageUrl && (
                <div className="p-4 rounded-2xl bg-slate-900 border border-amber-500/30 flex flex-col items-center text-center">
                  <div className="w-56 h-56 rounded-xl overflow-hidden border border-slate-700 bg-white p-2 relative">
                    <img
                      src={cert.imageUrl}
                      alt={cert.variety}
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono mt-3">
                    Registered Specimen Photograph
                  </span>
                </div>
              )}

              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2.5 text-left">
                <div className="text-xs font-cinzel font-bold text-amber-300">
                  Authorized Gemologists
                </div>
                <div>
                  <p className="text-sm font-serif font-bold text-white">
                    {studioCert.gemologistName}
                  </p>
                  <p className="text-xs text-slate-400">
                    {studioCert.gemologistTitle}
                  </p>
                </div>
                <div className="pt-2 border-t border-slate-800">
                  <p className="text-sm font-serif font-bold text-white">
                    {studioCert.secondGemologistName}
                  </p>
                  <p className="text-xs text-slate-400 leading-snug">
                    {studioCert.secondGemologistTitle}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-4 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
            <span>WTC Gem Lab &bull; World Trade Center, No 26, 5th Floor, Colombo 01</span>
            <span className="text-amber-400">{LAB_CONTACT_INFO.website}</span>
          </div>
        </div>
      )}
    </div>
  );
}
