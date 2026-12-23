import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { PropertyForm } from '../components/PropertyForm';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { buttonStyles } from '../components/ui/buttonStyles';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { extractErrorMessage, extractFieldErrors, isCanceledError } from '../services/api';
import { propertyService } from '../services/propertyService';

export function EditPropertyPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const { notify } = useToast();

  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadProperty = async () => {
      try {
        const res = await propertyService.getPropertyById(id, {
          signal: controller.signal,
          fresh: true,
        });
        if (!active) return;
        const loaded = res.property;
        if (!isAdmin && !loaded?.isOwner) {
          setLoadError('You do not have permission to edit this property listing.');
          return;
        }
        setProperty(loaded);
      } catch (err) {
        if (!active || isCanceledError(err)) return;
        setLoadError(extractErrorMessage(err, 'Property not found.'));
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProperty();
    return () => {
      active = false;
      controller.abort();
    };
  }, [id, isAdmin]);

  const returnPath = isAdmin ? '/admin' : '/dashboard';

  const handleUpdate = async (payload) => {
    try {
      setSubmitting(true);
      setServerError('');
      setFieldErrors({});
      const res = await propertyService.updateProperty(id, payload);
      const title = res.property?.title || payload.title;
      notify({
        type: 'success',
        title: 'Changes saved',
        message: isAdmin
          ? `"${title}" has been updated.`
          : `"${title}" updated and queued for review.`,
      });
      navigate(returnPath, {
        state: {
          notice: isAdmin
            ? `"${title}" has been updated.`
            : `"${title}" updated (${res.property?.approvalStatus || 'Pending Approval'}).`,
        },
      });
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Failed to update property.'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading property record..." fullScreen />;
  }

  if (loadError || !property) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <AlertBanner type="error" message={loadError || 'Property not found.'} />
        <div className="mt-6">
          <Link to={returnPath} className={buttonStyles({ variant: 'primary', size: 'md' })}>
            &larr; Return to {isAdmin ? 'Admin Portal' : 'Dashboard'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: isAdmin ? 'Admin Portal' : 'Dashboard', to: returnPath },
          { label: property.title, to: `/properties/${property._id}` },
          { label: 'Edit' },
        ]}
      />

      <div className="mt-5 pb-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
          Edit Listing
        </p>
        <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
          {property.title}
        </h1>
        <p className="mt-2 text-sm text-[#57595D]">
          {isAdmin
            ? 'Update INR valuation, architectural specifications, gallery media, or availability status.'
            : 'Editing an approved or rejected listing returns it to Pending Approval for administrator verification.'}
        </p>
      </div>

      <PropertyForm
        initialValues={property}
        onSubmit={handleUpdate}
        submitLabel="Save Changes"
        submitting={submitting}
        serverError={serverError}
        serverFieldErrors={fieldErrors}
        onCancel={() => navigate(returnPath)}
        allowDraftOption={!isAdmin}
      />
    </div>
  );
}
