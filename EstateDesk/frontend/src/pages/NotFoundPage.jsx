import { Link } from 'react-router-dom';
import { buttonStyles } from '../components/ui/buttonStyles';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#936F2B]">
        Error 404
      </p>
      <h1 className="mt-3 font-serif text-4xl font-normal text-[#181A1C] sm:text-6xl">
        Page <span className="italic">Not Found</span>
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-[#57595D]">
        The residence or page you are looking for may have been moved, removed, or does not exist.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className={buttonStyles({ variant: 'primary', size: 'md' })}>
          Back to Home
        </Link>
        <Link to="/properties" className={buttonStyles({ variant: 'secondary', size: 'md' })}>
          Browse Residences
        </Link>
      </div>
    </div>
  );
}
