import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PropertyForm } from '../components/PropertyForm';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { useToast } from '../context/useToast';
import { extractErrorMessage, extractFieldErrors } from '../services/api';
import { propertyService } from '../services/propertyService';

export function AddPropertyPage() {
  const navigate = useNavigate();
  const { notify } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const handleCreate = async (payload) => {
    try {
      setSubmitting(true);
      setServerError('');
      setFieldErrors({});
      const res = await propertyService.createProperty(payload);
      const title = res.property?.title || payload.title;
      notify({
        type: 'success',
        title: 'Property published',
        message: `"${title}" is now live in the EstateDesk directory.`,
      });
      navigate('/admin', {
        state: { notice: `"${title}" has been published.` },
      });
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Failed to create property.'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Admin Portal', to: '/admin' },
          { label: 'Publish Listing' },
        ]}
      />

      <div className="mt-5 pb-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
          Inventory Management
        </p>
        <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
          Publish New <span className="italic">Residence</span>
        </h1>
        <p className="mt-2 text-sm text-[#57595D]">
          Record architectural details, pricing, and cover photography for the public catalog.
        </p>
      </div>

      <PropertyForm
        onSubmit={handleCreate}
        submitLabel="Publish Property"
        submitting={submitting}
        serverError={serverError}
        serverFieldErrors={fieldErrors}
        onCancel={() => navigate('/admin')}
      />
    </div>
  );
}
