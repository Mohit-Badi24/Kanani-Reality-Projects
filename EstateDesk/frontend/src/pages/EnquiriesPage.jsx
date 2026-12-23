import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertBanner } from '../components/AlertBanner';
import { EmptyState } from '../components/EmptyState';
import { ArrowRightIcon, MessageIcon } from '../components/Icons';
import { StatusBadge } from '../components/StatusBadge';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { Pagination } from '../components/ui/Pagination';
import { TableSkeleton } from '../components/ui/Skeletons';
import { buttonStyles } from '../components/ui/buttonStyles';
import { extractErrorMessage, isCanceledError } from '../services/api';
import { enquiryService } from '../services/enquiryService';
import { formatDate, formatPrice } from '../utils/formatters';

const STATUS_FILTER_OPTIONS = ['All', 'New', 'Contacted', 'In Progress', 'Closed'];

export function EnquiriesPage() {
  const [enquiries, setEnquiries] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');

  const currentKey = `${page}|${statusFilter}`;
  const loading = loadedKey !== currentKey && !error;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    enquiryService
      .getMyEnquiries(
        { page, limit: 10, status: statusFilter !== 'All' ? statusFilter : '' },
        { signal: controller.signal }
      )
      .then((res) => {
        if (!active) return;
        setEnquiries(res.enquiries || []);
        setPagination(res.pagination || { total: 0, page: 1, totalPages: 1 });
        setError('');
        setLoadedKey(currentKey);
      })
      .catch((err) => {
        if (!active || isCanceledError(err)) return;
        setError(extractErrorMessage(err, 'Unable to load your enquiries.'));
        setLoadedKey(currentKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [page, statusFilter, currentKey]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', to: '/' },
          { label: 'Dashboard', to: '/dashboard' },
          { label: 'My Enquiries' },
        ]}
      />

      <div className="mt-5 flex flex-col gap-4 border-b border-[#DED8CA] pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
            Client Correspondence
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
            My <span className="italic">Enquiries</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#57595D]">
            Track all viewing requests and dossier enquiries submitted from your EstateDesk account.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter enquiries by status"
          className="rounded-[2px] border border-[#DED8CA] bg-white px-3.5 py-2 text-sm text-[#181A1C] focus:border-[#181A1C] focus:outline-none"
        >
          {STATUS_FILTER_OPTIONS.map((status) => (
            <option key={status} value={status}>
              {status === 'All' ? 'All Statuses' : status}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-8">
        {error && (
          <div className="mb-6">
            <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
          </div>
        )}

        {loading ? (
          <TableSkeleton rows={5} />
        ) : enquiries.length === 0 ? (
          <EmptyState
            icon={<MessageIcon className="h-7 w-7 text-[#936F2B]" />}
            title="No enquiries recorded"
            description="Open any residence in our collection and submit the advisory enquiry form to start a conversation."
            action={
              <Link to="/properties" className={buttonStyles({ variant: 'primary', size: 'md' })}>
                Explore Residences
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {enquiries.map((item) => (
              <article
                key={item._id}
                className="border border-[#DED8CA] bg-white p-5 transition hover:border-[#B38B41] sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <StatusBadge value={item.status} />
                      <span className="text-xs text-[#77746C]">
                        Submitted {formatDate(item.createdAt)}
                      </span>
                    </div>

                    {item.property ? (
                      <Link
                        to={`/properties/${item.property._id}`}
                        className="mt-2 inline-flex items-center gap-2 font-serif text-xl font-medium text-[#181A1C] hover:text-[#936F2B]"
                      >
                        {item.property.title}
                        <ArrowRightIcon className="h-4 w-4" />
                      </Link>
                    ) : (
                      <p className="mt-2 font-serif text-xl text-[#77746C]">
                        Listing No Longer Available
                      </p>
                    )}

                    {item.property && (
                      <p className="mt-1 text-xs text-[#57595D]">
                        {item.property.location} &middot;{' '}
                        {formatPrice(item.property.price, item.property.listingType)}
                      </p>
                    )}
                  </div>

                  <div className="text-right text-xs text-[#77746C]">
                    <p>{item.email}</p>
                    <p className="mt-0.5 tabular-nums">{item.phone}</p>
                  </div>
                </div>

                <p className="mt-4 border-t border-[#EBE6DC] pt-3.5 text-sm leading-relaxed text-[#57595D]">
                  {item.message}
                </p>
              </article>
            ))}

            <div className="pt-4">
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.total}
                itemLabel="enquiries"
                onPageChange={setPage}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
