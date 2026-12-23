import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRightIcon } from '../Icons';

export function Breadcrumbs({ items = [] }) {
  if (!items.length) return null;

  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#78756E]">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <Fragment key={`${item.label}-${idx}`}>
            {idx > 0 && <ChevronRightIcon className="h-3.5 w-3.5 text-[#B68D40]" />}
            {isLast || !item.to ? (
              <span
                className={isLast ? 'max-w-[240px] truncate font-semibold text-[#16181A] sm:max-w-md' : ''}
                aria-current={isLast ? 'page' : undefined}
              >
                {item.label}
              </span>
            ) : (
              <Link to={item.to} className="transition hover:text-[#16181A]">
                {item.label}
              </Link>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
