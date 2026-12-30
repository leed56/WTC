export interface StudioCertificate {
  reportNumber: string;
  issueDate: string;
  itemDescription: string;
  stoneType: string;
  species: string;
  variety: string;
  shapeAndCut: string;
  weight: string;
  dimensions: string;
  color: string;
  transparency: string;
  origin?: string;
  treatment: string;
  refractiveIndex: string;
  specificGravity: string;
  opticCharacter: string;
  fluorescence: string;
  microscopicObservations: string;
  comments: string;
  imageUrl: string;
  incandescentImageUrl?: string;
  gemologistName: string;
  gemologistTitle?: string;
  secondGemologistName: string;
  secondGemologistTitle?: string;
  pvcBigTitle?: string;
  pvcTreatmentTag?: string;
  securityHash?: string;
  status: 'Issued' | 'Draft';
  // Back-side editable institutional settings
  brandTop?: string;
  brandMain?: string;
  brandFull?: string;
  brandMotto?: string;
  brandLocation?: string;
  condTitle?: string;
  condP1?: string;
  condP2?: string;
  condP3?: string;
  address?: string;
  website?: string;
  email?: string;
  phone?: string;
  verifyUrl?: string;
}

export const DEFAULT_STUDIO_CERT: StudioCertificate = {
  reportNumber: 'WTC-26-1001',
  issueDate: '2026-12-04',
  itemDescription: 'Single Loose Stone',
  stoneType: 'Natural',
  species: 'Natural Corundum',
  variety: 'Natural Blue Sapphire',
  shapeAndCut: 'Cushion Mixed Cut',
  weight: '3.50 Carats',
  dimensions: '9.20 × 7.80 × 5.10 mm',
  color: 'Vivid Royal Blue',
  transparency: 'Transparent',
  origin: 'Sri Lanka (Ceylon)',
  treatment: 'No Indications of Thermal Treatment (Unheated)',
  refractiveIndex: '',
  specificGravity: '',
  opticCharacter: '',
  fluorescence: '',
  microscopicObservations: '',
  comments: '',
  imageUrl: '',
  incandescentImageUrl: '',
  gemologistName: 'Sangeeth Fernando',
  gemologistTitle: 'Gemmologist (UOM)',
  secondGemologistName: 'S. Wijekoon',
  secondGemologistTitle: 'BSc.(special) in Mineral Resources and Technology (UWU), Gemology (GJRTI)',
  pvcBigTitle: 'NATURAL SAPPHIRE',
  pvcTreatmentTag: 'UNHEATED',
  status: 'Issued',
  brandTop: 'W T C',
  brandMain: 'GEM LAB',
  brandFull: 'WORLD TRADE CENTER GEMOLOGICAL LABORATORY',
  brandMotto: 'ANALYSE  •  IDENTIFY  •  ASSURE',
  brandLocation: 'COLOMBO  •  SRI LANKA',
  condTitle: 'EXAMINATION SCOPE & REPORT CONDITIONS',
  condP1:
    'This report expresses the independent gemological opinion of WTC Gem Lab based on standard optical, physical, and microscopic examination at the time of testing. Measurements and photographs are for identification reference only and do not constitute an appraisal, warranty, or valuation.',
  condP2:
    'Minor variations in weight and measurements may occur due to calibration tolerances or environmental factors. Weight is reported to the nearest 0.01 carat.',
  condP3:
    'Findings apply solely to the gemstone in its examined state on the issue date; any subsequent thermal, chemical, or physical alteration invalidates this report. Verify authenticity online at wtcgemlab.lk/verify using the Report Number.',
  address: 'World Trade Center, No. 26, 5th Floor, Colombo 01, Sri Lanka',
  website: 'wtcgemlab.lk',
  email: 'inquiry@wtcgemlab.lk',
  phone: '+94 77 577 3246',
  verifyUrl: 'wtcgemlab.lk/verify',
};
