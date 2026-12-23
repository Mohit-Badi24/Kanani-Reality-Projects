import PlaceholderView from '../components/common/PlaceholderView';

export default function CustomersPage() {
  return (
    <PlaceholderView
      title="Customer Management"
      description="Maintain customer directories, B2B GSTIN profiles, and outstanding receivables ledgers."
      badge="Milestone 4"
      features={[
        'Customer profile CRUD & phone index',
        'B2B GSTIN validation & state code mapping',
        'Purchase history & invoice statements',
        'Receivables and outstanding dues balance',
      ]}
    />
  );
}
