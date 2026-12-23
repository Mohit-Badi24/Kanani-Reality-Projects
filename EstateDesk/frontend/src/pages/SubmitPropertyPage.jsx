import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PropertyForm } from '../components/PropertyForm';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { extractErrorMessage, extractFieldErrors } from '../services/api';
import { propertyService } from '../services/propertyService';

export function SubmitPropertyPage() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { notify } = useToast();

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});

    try {
      const res = await propertyService.createProperty(payload);
      const created = res?.property;
      const isDraft = created?.approvalStatus === 'Draft';
      const title = created?.title || payload.title;

      notify({
        type: 'success',
        title: isAdmin
          ? 'Listing published'
          : isDraft
          ? 'Draft saved'
          : 'Listing submitted for review',
        message: isAdmin
          ? `"${title}" is now live in the directory.`
          : isDraft
          ? `"${title}" was saved to your drafts.`
          : `"${title}" has entered Pending Approval.`,
      });

      navigate(isAdmin ? '/admin' : '/dashboard', {
        state: {
          notice: isAdmin
            ? `"${title}" published.`
            : `"${title}" submitted (${created?.approvalStatus || 'Pending Approval'}).`,
        },
      });
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Unable to submit property listing.'));
      setServerFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: isAdmin ? 'Admin Portal' : 'Dashboard', to: isAdmin ? '/admin' : '/dashboard' },
          { label: 'Submit Listing' },
        ]}
      />

      <div className="mt-5 mb-8 border-b border-[#DED8CA] pb-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
          Portfolio Intake
        </p>
        <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
          Submit a <span className="italic">Property Listing</span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#57595D]">
          {isAdmin
            ? 'Publish a new INR property listing directly to the public directory.'
            : 'Submit your INR property listing with gallery photos and floor plans. New submissions enter administrator approval before public listing.'}
        </p>
      </div>

      <PropertyForm
        submitLabel={isAdmin ? 'Publish Listing' : 'Submit Listing'}
        submitting={submitting}
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        onSubmit={handleSubmit}
        onCancel={() => navigate(isAdmin ? '/admin' : '/dashboard')}
        allowDraftOption={!isAdmin}
      />
    </div>
  );
}
