import PlaceholderView from '../components/common/PlaceholderView';

export default function BillingPage() {
  return (
    <PlaceholderView
      title="Billing & Point of Sale (POS)"
      description="Fast counter checkout with atomic stock deductions, GST calculation, and multi-tender payments."
      badge="Milestone 4"
      features={[
        'Barcode scanner & item search',
        'Contextual Indian GST (CGST/SGST vs IGST)',
        'Split payments (Cash, UPI, Card, Net Banking)',
        'Thermal receipt (80mm) & A4 GST Tax Invoice view',
        'Credit notes & sales returns',
      ]}
    />
  );
}
