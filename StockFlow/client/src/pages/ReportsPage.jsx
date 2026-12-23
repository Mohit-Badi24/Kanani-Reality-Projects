import PlaceholderView from '../components/common/PlaceholderView';

export default function ReportsPage() {
  return (
    <PlaceholderView
      title="Reports & Analytics"
      description="Financial statements, GST liability breakdown (GSTR-1 helper), and margin analysis."
      badge="Milestone 5"
      features={[
        'GSTR-1 B2B / B2C tax liability summaries',
        'Gross margin & COGS profitability reports',
        'Fast-moving vs slow-moving SKU analysis',
        'Interactive Recharts sales trend visuals',
      ]}
    />
  );
}
