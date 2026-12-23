import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { extractErrorMessage, extractFieldErrors } from '../services/api';
import { enquiryService } from '../services/enquiryService';
import { AlertBanner } from './AlertBanner';
import { Button } from './ui/Button';
import { InputField, TextareaField } from './ui/FormField';

export function PropertyEnquiryForm({ propertyId, propertyTitle }) {
  const { user, isAuthenticated } = useAuth();
  const { notify } = useToast();

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    message: `I would like to request additional details and schedule a viewing for "${propertyTitle}".`,
  });

  const effectiveName = form.name || user?.name || '';
  const effectiveEmail = form.email || user?.email || '';

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[name];
        return copy;
      });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (effectiveName.trim().length < 2) nextErrors.name = 'Name must be at least 2 characters.';
    if (!/^\S+@\S+\.\S+$/.test(effectiveEmail.trim())) nextErrors.email = 'Valid email required.';
    const digits = form.phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      nextErrors.phone = 'Enter a valid 7–15 digit phone number.';
    }
    if (form.message.trim().length < 10) {
      nextErrors.message = 'Please enter at least 10 characters.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setServerError('');
    try {
      await enquiryService.createEnquiry({
        propertyId,
        name: effectiveName.trim(),
        email: effectiveEmail.trim(),
        phone: form.phone.trim(),
        message: form.message.trim(),
      });
      setSubmitted(true);
      setForm((prev) => ({
        ...prev,
        phone: '',
        message: '',
      }));
      notify({
        type: 'success',
        title: 'Enquiry recorded',
        message: 'Your enquiry is saved in the EstateDesk advisory desk.',
      });
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Unable to submit your enquiry.'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="border border-[#DED8CA] bg-[#FAF8F4] p-6">
      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
        Advisory Desk
      </p>
      <h3 className="mt-1 font-serif text-xl font-normal text-[#181A1C]">
        Request Viewing or Dossier
      </h3>

      {submitted ? (
        <div className="mt-4 space-y-4">
          <AlertBanner
            type="success"
            message="Your enquiry has been saved with status 'New'. Our team tracks all requests in the EstateDesk advisory queue."
          />
          <div className="flex flex-wrap gap-3">
            <Button type="button" variant="secondary" size="sm" onClick={() => setSubmitted(false)}>
              Send Another Enquiry
            </Button>
            {isAuthenticated && (
              <Link
                to="/enquiries"
                className="inline-flex items-center text-xs font-semibold uppercase tracking-[0.12em] text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
              >
                Track in My Enquiries
              </Link>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5" noValidate>
          {serverError && <AlertBanner type="error" message={serverError} />}

          <InputField
            id="enquiry-name"
            name="name"
            type="text"
            label="Full Name"
            required
            value={effectiveName}
            onChange={handleChange}
            placeholder="e.g. Aarav Mehta"
            error={fieldErrors.name}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <InputField
              id="enquiry-email"
              name="email"
              type="email"
              label="Email"
              required
              value={effectiveEmail}
              onChange={handleChange}
              placeholder="name@example.com"
              error={fieldErrors.email}
            />
            <InputField
              id="enquiry-phone"
              name="phone"
              type="tel"
              label="Phone Number"
              required
              value={form.phone}
              onChange={handleChange}
              placeholder="+91 98201 11223"
              error={fieldErrors.phone}
            />
          </div>

          <TextareaField
            id="enquiry-message"
            name="message"
            label="Message"
            required
            rows={3}
            value={form.message}
            onChange={handleChange}
            error={fieldErrors.message}
          />

          <Button type="submit" variant="primary" size="md" loading={submitting} className="w-full">
            {submitting ? 'Recording Enquiry...' : 'Submit Property Enquiry'}
          </Button>
        </form>
      )}
    </div>
  );
}
