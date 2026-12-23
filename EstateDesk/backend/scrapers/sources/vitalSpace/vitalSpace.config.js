import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..', '..', '..');
const projectRoot = path.resolve(backendRoot, '..');

export const vitalSpaceConfig = {
  sourceName: 'Vital Space',
  sourceWebsiteUrl: 'https://vitalspace.in',
  ahmedabadListingUrl: 'https://vitalspace.in/property/ahmedabad',
  robotsUrl: 'https://vitalspace.in/robots.txt',
  termsUrl: 'https://vitalspace.in/terms-and-condition',
  city: 'Ahmedabad',
  maxRecords: 25,
  maxListingPages: 6,
  requestDelayMs: 700,
  requestTimeoutMs: 15000,
  disallowedPrefixes: ['/api/', '/private/', '/dashboard/'],
  userAgent: 'EstateDesk-PoC-ResearchBot/1.0 (+http://localhost; non-commercial-poc)',
  outputJsonPath: path.join(
    backendRoot,
    'scrapers',
    'output',
    'vitalspace_ahmedabad_poc.json'
  ),
  outputReportPath: path.join(projectRoot, 'VITALSPACE_EXTRACTION_POC_REPORT.md'),
};
