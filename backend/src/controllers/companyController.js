import { Company } from '../models/index.js';
import { HttpError } from '../middleware/index.js';

export async function getCompany(req, res) {
  const company = await Company.findOne();
  res.json(company);
}

const EDITABLE = [
  'name', 'tagline', 'address', 'gstin', 'pan', 'phone', 'altPhone', 'email', 'website', 'logo',
  'bank', 'upiId', 'invoicePrefix', 'quotationPrefix', 'defaultDueDays', 'quotationValidityDays',
  'defaultGstRate', 'roundOff', 'showHsnSummary', 'pdfTheme', 'terms', 'quotationTerms', 'signatoryName',
];

export async function updateCompany(req, res) {
  const body = req.body || {};
  if (body.logo && !/^data:image\/(png|jpe?g);base64,/.test(body.logo)) {
    throw new HttpError(400, 'Logo must be a PNG or JPG image');
  }
  if (body.pdfTheme && !/^#[0-9a-fA-F]{6}$/.test(body.pdfTheme)) {
    throw new HttpError(400, 'Theme colour must be a hex value like #166534');
  }
  const company = (await Company.findOne()) || new Company({ name: body.name || 'My Company' });
  for (const key of EDITABLE) {
    if (body[key] !== undefined) company.set(key, body[key]);
  }
  await company.save();
  res.json(company);
}
