const TYPE_DISPLAY_MAP = {
  'Extention Box': 'Extension Box',
  'CCTV Camara': 'CCTV Camera',
  Curtens: 'Curtains',
  'Reachargeble Cells': 'Rechargeable Cells',
  'Reachargeble Sokets': 'Rechargeable Sockets',
  'HDMx Matrics': 'HDMI Matrix',
  Mike: 'Microphone',
  'Laptop /Adapter': 'Laptop & Adapter',
};

const NAME_DISPLAY_MAP = {
  'Extention Box Fixed': 'Extension Box (Fixed)',
  'Extention Box- Fixed': 'Extension Box (Fixed)',
  'Platic Chair': 'Plastic Chair',
  'Blur iron Chair': 'Blue Iron Chair',
  'CCTV Camara': 'CCTV Camera',
  Curtens: 'Curtains',
  'Screen sharing HDML Cable': 'Screen Sharing HDMI Cable',
  'ESSL Face Bio Matric Device': 'ESSL Face Biometric Device',
  'Sokets - Cells': 'Rechargeable Cells',
  'Sokets - Cells (Small)': 'Rechargeable Cells (Small)',
  'Sokets - Everyday': 'Rechargeable Sockets (Everyday)',
  'Almirah – Two-Door -Big': 'Almirah – Two-Door (Big)',
  'Almirah – Two-Door, Big': 'Almirah – Two-Door (Big)',
  'Almirah – Two-Door, Small': 'Almirah – Two-Door (Small)',
  'Celling Fan': 'Ceiling Fan',
  'Body Mike- Wireless': 'Body Mic (Wireless)',
  'Hand Mike': 'Hand Mic',
  'Podium Mike': 'Podium Mic',
  'Mike Receiver Box': 'Mic Receiver Box',
  'Speaker- Attached': 'Speaker (Attached)',
  'Printer - HP Colour Printer': 'HP Colour Printer',
  'Samsung TV Remote': 'Samsung TV Remote',
  'Projector Screen': 'Projector Screen',
};

const CATEGORY_DISPLAY_MAP = {
  'Platic Chair': 'Plastic Chair',
  'CCTV Camara': 'CCTV Camera',
  'Extention Box Fixed': 'Extension Box (Fixed)',
  'Extention Box- Fixed': 'Extension Box (Fixed)',
  'Celling Fan': 'Ceiling Fan',
  Curtens: 'Curtains',
  'Almirah – Two-Door -Big': 'Almirah – Two-Door (Big)',
  'Screen sharing HDML Cable': 'Screen Sharing HDMI Cable',
  'ESSL Face Bio Matric Device': 'ESSL Face Biometric Device',
};

const DOMAIN_GROUP_ORDER = [
  'Electronics & Audio-Visual',
  'IT & Computing',
  'Electrical & Power',
  'Fans & Cooling',
  'Storage & Fixtures',
  'Chairs',
  'Tables',
  'Lights',
];

const TYPE_TO_DOMAIN_GROUP = {
  Chairs: 'Chairs',
  Table: 'Tables',
  Lights: 'Lights',
  Fan: 'Fans & Cooling',
  AC: 'Fans & Cooling',
  'Extension Box': 'Electrical & Power',
  'Rechargeable Cells': 'Electrical & Power',
  'Rechargeable Sockets': 'Electrical & Power',
  Projector: 'Electronics & Audio-Visual',
  'CCTV Camera': 'Electronics & Audio-Visual',
  Microphone: 'Electronics & Audio-Visual',
  Speakers: 'Electronics & Audio-Visual',
  TV: 'Electronics & Audio-Visual',
  'TV Remote': 'Electronics & Audio-Visual',
  'TV Stand': 'Electronics & Audio-Visual',
  Amplifier: 'Electronics & Audio-Visual',
  'HDMI Matrix': 'Electronics & Audio-Visual',
  'HDMI Cable': 'Electronics & Audio-Visual',
  'Wifi Box': 'Electronics & Audio-Visual',
  'FRS Device': 'Electronics & Audio-Visual',
  'Bar Coder': 'Electronics & Audio-Visual',
  Desktop: 'IT & Computing',
  'Laptop & Adapter': 'IT & Computing',
  'Writing Pad – One by Wacom': 'IT & Computing',
  Printer: 'IT & Computing',
  'Kinect Device / Adapter': 'IT & Computing',
  'DGS Spark': 'IT & Computing',
  'Almirah – Two-Door': 'Storage & Fixtures',
  'Wooden Easel Stands': 'Storage & Fixtures',
  Curtains: 'Storage & Fixtures',
};

function normalizeStockType(rawType = '') {
  const t = String(rawType || '').trim();
  return TYPE_DISPLAY_MAP[t] || t || 'Other';
}

function normalizeStockName(rawName = '', rawType = '') {
  const n = String(rawName || '').trim();
  if (!n) {
    const cleanType = normalizeStockType(rawType);
    return `${cleanType} (Unspecified)`;
  }
  return NAME_DISPLAY_MAP[n] || n;
}

function getDomainGroup(rawType = '') {
  const cleanType = normalizeStockType(rawType);
  return TYPE_TO_DOMAIN_GROUP[cleanType] || 'Other Equipment';
}

function normalizeCategoryLabel(rawCat = '') {
  const c = String(rawCat || '').trim();
  return CATEGORY_DISPLAY_MAP[c] || c;
}

module.exports = {
  normalizeStockType,
  normalizeStockName,
  normalizeCategoryLabel,
  getDomainGroup,
  DOMAIN_GROUP_ORDER,
};
