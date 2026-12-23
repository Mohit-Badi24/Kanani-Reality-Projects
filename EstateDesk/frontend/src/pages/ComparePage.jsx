import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { CompareIcon, StarIcon, TrashIcon } from '../components/Icons';
import { StatusBadge } from '../components/StatusBadge';
import { Breadcrumbs } from '../components/ui/Breadcrumbs';
import { Button } from '../components/ui/Button';
import { buttonStyles } from '../components/ui/buttonStyles';
import { useCompare } from '../context/useCompare';
import {
  FALLBACK_PROPERTY_IMAGE,
  formatArea,
  formatPrice,
  handlePropertyImageError,
} from '../utils/formatters';

export function ComparePage() {
  const { comparedProperties, maxCompare, removeFromCompare, clearCompare } = useCompare();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Compare Properties' }]} />

      <div className="mt-5 flex flex-col gap-4 border-b border-[#DED8CA] pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#936F2B]">
            Side-by-Side Evaluation
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-normal text-[#181A1C] sm:text-5xl">
            Compare <span className="italic">Residences</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm text-[#57595D]">
            Evaluate up to {maxCompare} selected listings across INR pricing, architectural
            dimensions, and amenities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link to="/properties" className={buttonStyles({ variant: 'secondary', size: 'sm' })}>
            Add Properties
          </Link>
          {comparedProperties.length > 0 && (
            <Button variant="dangerSoft" size="sm" onClick={clearCompare}>
              <TrashIcon className="h-3.5 w-3.5" />
              Clear All
            </Button>
          )}
        </div>
      </div>

      <div className="mt-10">
        {comparedProperties.length === 0 ? (
          <EmptyState
            icon={<CompareIcon className="h-7 w-7 text-[#936F2B]" />}
            title="No properties selected for comparison"
            description="Select the compare button on any property card or detail page to place up to four listings side by side."
            action={
              <Link to="/properties" className={buttonStyles({ variant: 'primary', size: 'md' })}>
                Browse Residences
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto border border-[#DED8CA] bg-white">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#DED8CA] bg-[#FAF8F4]">
                  <th className="w-44 p-4 align-bottom text-[10px] font-semibold uppercase tracking-[0.18em] text-[#77746C]">
                    Specification
                  </th>
                  {comparedProperties.map((prop) => (
                    <th key={prop._id} className="w-64 border-l border-[#EBE6DC] p-4 align-top">
                      <div className="relative aspect-[16/10] overflow-hidden rounded-[2px] bg-[#EFEAE0]">
                        <img
                          src={prop.imageUrl || FALLBACK_PROPERTY_IMAGE}
                          alt={prop.title}
                          onError={handlePropertyImageError}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <Link
                        to={`/properties/${prop._id}`}
                        className="mt-3 block font-serif text-lg font-medium text-[#181A1C] hover:text-[#936F2B]"
                      >
                        {prop.title}
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeFromCompare(prop._id)}
                        className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#9B2219] hover:underline"
                      >
                        <TrashIcon className="h-3 w-3" />
                        Remove
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBE6DC]">
                <tr>
                  <th className="bg-[#FAF8F4] p-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Location
                  </th>
                  {comparedProperties.map((prop) => (
                    <td key={`${prop._id}-loc`} className="border-l border-[#EBE6DC] p-4 text-[#181A1C]">
                      {prop.location}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[#FAF8F4] p-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Price (INR)
                  </th>
                  {comparedProperties.map((prop) => (
                    <td
                      key={`${prop._id}-price`}
                      className="border-l border-[#EBE6DC] p-4 font-serif text-lg font-medium text-[#181A1C] tabular-nums"
                    >
                      {formatPrice(prop.price, prop.listingType)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[#FAF8F4] p-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Property Type
                  </th>
                  {comparedProperties.map((prop) => (
                    <td key={`${prop._id}-type`} className="border-l border-[#EBE6DC] p-4 text-[#57595D]">
                      {prop.propertyType}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[#FAF8F4] p-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Listing Type
                  </th>
                  {comparedProperties.map((prop) => (
                    <td key={`${prop._id}-list`} className="border-l border-[#EBE6DC] p-4">
                      <StatusBadge value={prop.listingType} />
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[#FAF8F4] p-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Availability
                  </th>
                  {comparedProperties.map((prop) => (
                    <td key={`${prop._id}-avail`} className="border-l border-[#EBE6DC] p-4">
                      <StatusBadge value={prop.availabilityStatus} />
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[#FAF8F4] p-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Bedrooms
                  </th>
                  {comparedProperties.map((prop) => (
                    <td
                      key={`${prop._id}-bed`}
                      className="border-l border-[#EBE6DC] p-4 text-[#181A1C] tabular-nums"
                    >
                      {prop.bedrooms}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[#FAF8F4] p-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Bathrooms
                  </th>
                  {comparedProperties.map((prop) => (
                    <td
                      key={`${prop._id}-bath`}
                      className="border-l border-[#EBE6DC] p-4 text-[#181A1C] tabular-nums"
                    >
                      {prop.bathrooms}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[#FAF8F4] p-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Interior Area
                  </th>
                  {comparedProperties.map((prop) => (
                    <td
                      key={`${prop._id}-area`}
                      className="border-l border-[#EBE6DC] p-4 text-[#181A1C] tabular-nums"
                    >
                      {formatArea(prop.areaSqFt)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[#FAF8F4] p-4 text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Rating
                  </th>
                  {comparedProperties.map((prop) => (
                    <td key={`${prop._id}-rate`} className="border-l border-[#EBE6DC] p-4 text-[#57595D]">
                      {prop.reviewCount > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-[#181A1C] tabular-nums">
                          <StarIcon filled className="h-3.5 w-3.5 text-[#B38B41]" />
                          {Number(prop.averageRating).toFixed(1)} ({prop.reviewCount})
                        </span>
                      ) : (
                        'No reviews yet'
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th className="bg-[#FAF8F4] p-4 align-top text-xs font-semibold uppercase tracking-[0.12em] text-[#57595D]">
                    Amenities
                  </th>
                  {comparedProperties.map((prop) => (
                    <td
                      key={`${prop._id}-amen`}
                      className="border-l border-[#EBE6DC] p-4 align-top text-xs text-[#57595D]"
                    >
                      {Array.isArray(prop.amenities) && prop.amenities.length > 0 ? (
                        <ul className="space-y-1">
                          {prop.amenities.map((a) => (
                            <li key={a}>&bull; {a}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-[#77746C]">Not listed</span>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
