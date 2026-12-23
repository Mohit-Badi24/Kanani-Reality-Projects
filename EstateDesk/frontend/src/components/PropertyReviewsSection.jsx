import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { useToast } from '../context/useToast';
import { extractErrorMessage, isCanceledError } from '../services/api';
import { reviewService } from '../services/reviewService';
import { formatDate } from '../utils/formatters';
import { AlertBanner } from './AlertBanner';
import { ConfirmModal } from './ConfirmModal';
import { EditIcon, StarIcon, TrashIcon } from './Icons';
import { Button } from './ui/Button';
import { Pagination } from './ui/Pagination';

export function PropertyReviewsSection({
  propertyId,
  initialAverage = 0,
  initialCount = 0,
  onSummaryChange,
}) {
  const { isAuthenticated, isAdmin } = useAuth();
  const { notify } = useToast();

  const [reviews, setReviews] = useState([]);
  const [summary, setSummary] = useState({
    averageRating: initialAverage,
    reviewCount: initialCount,
  });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [editingReviewId, setEditingReviewId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const currentKey = `${propertyId}|${page}|${refreshTick}`;
  const loading = loadedKey !== currentKey && !error;

  const reloadReviews = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    reviewService
      .getPropertyReviews(propertyId, { page, limit: 5 }, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setReviews(res.reviews || []);
        const nextSummary = res.summary || { averageRating: 0, reviewCount: 0 };
        setSummary(nextSummary);
        onSummaryChange?.(nextSummary);
        setTotalPages(res.pagination?.totalPages || 1);
        setError('');
        setLoadedKey(currentKey);
      })
      .catch((err) => {
        if (!active || isCanceledError(err)) return;
        setError(extractErrorMessage(err, 'Unable to load property reviews.'));
        setLoadedKey(currentKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [propertyId, page, currentKey, onSummaryChange]);

  const loadReviews = reloadReviews;

  const userHasReviewed = reviews.some((r) => r.isMine);

  const startEdit = (review) => {
    setEditingReviewId(review._id);
    setRating(review.rating);
    setComment(review.comment);
    setFormError('');
  };

  const cancelEdit = () => {
    setEditingReviewId(null);
    setRating(5);
    setComment('');
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = comment.trim();
    if (trimmed.length < 5) {
      setFormError('Please enter at least 5 characters for your review.');
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      if (editingReviewId) {
        await reviewService.updateReview(editingReviewId, { rating, comment: trimmed });
        notify({
          type: 'success',
          title: 'Review updated',
          message: 'Your updated rating has been published.',
        });
        cancelEdit();
      } else {
        await reviewService.createPropertyReview(propertyId, { rating, comment: trimmed });
        notify({
          type: 'success',
          title: 'Review published',
          message: 'Thank you for sharing your perspective.',
        });
        setRating(5);
        setComment('');
        setPage(1);
      }
      await loadReviews({ targetPage: 1 });
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Failed to submit review.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await reviewService.deleteReview(deleteTarget._id);
      if (editingReviewId === deleteTarget._id) {
        cancelEdit();
      }
      notify({
        type: 'info',
        title: 'Review deleted',
        message: 'The review has been removed.',
      });
      setDeleteTarget(null);
      await loadReviews({ targetPage: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to delete review.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="border-t border-[#DED8CA] pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#936F2B]">
            Verified Impressions
          </p>
          <h2 className="mt-1.5 font-serif text-2xl font-normal text-[#181A1C]">
            Resident &amp; Visitor Reviews
          </h2>
        </div>

        <div className="flex items-center gap-2 border border-[#DED8CA] bg-white px-3.5 py-2">
          <StarIcon filled={summary.reviewCount > 0} className="h-4 w-4 text-[#B38B41]" />
          <span className="font-serif text-lg font-medium text-[#181A1C] tabular-nums">
            {summary.reviewCount > 0 ? Number(summary.averageRating).toFixed(1) : '—'}
          </span>
          <span className="text-xs text-[#77746C] tabular-nums">
            ({summary.reviewCount} {summary.reviewCount === 1 ? 'review' : 'reviews'})
          </span>
        </div>
      </div>

      {/* Review Composer */}
      <div className="mt-6 border border-[#DED8CA] bg-white p-5 sm:p-6">
        {!isAuthenticated ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[#57595D]">
              Sign in to share your rating and review for this residence.
            </p>
            <Link
              to="/login"
              className="text-xs font-semibold uppercase tracking-[0.14em] text-[#936F2B] underline underline-offset-4 hover:text-[#181A1C]"
            >
              Sign in to Review
            </Link>
          </div>
        ) : userHasReviewed && !editingReviewId ? (
          <p className="text-sm text-[#57595D]">
            You have already posted a review for this residence. You can edit or remove it below.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#181A1C]">
                {editingReviewId ? 'Edit Your Review' : 'Write a Review'}
              </p>
              <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
                    aria-pressed={rating === star}
                    className="p-0.5 text-[#B38B41] transition hover:scale-110"
                  >
                    <StarIcon filled={star <= rating} className="h-5 w-5" />
                  </button>
                ))}
                <span className="ml-2 text-xs font-medium text-[#57595D] tabular-nums">
                  {rating}/5
                </span>
              </div>
            </div>

            {formError && <AlertBanner type="error" message={formError} />}

            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={1200}
              placeholder="Share observations on architecture, natural light, neighborhood connectivity, or condition..."
              className="w-full rounded-[2px] border border-[#D4CEC0] bg-white px-3.5 py-2.5 text-sm text-[#181A1C] focus:border-[#181A1C] focus:outline-none"
            />

            <div className="flex items-center justify-end gap-2">
              {editingReviewId && (
                <Button type="button" variant="secondary" size="sm" onClick={cancelEdit}>
                  Cancel
                </Button>
              )}
              <Button type="submit" variant="primary" size="sm" loading={submitting}>
                {submitting
                  ? 'Submitting...'
                  : editingReviewId
                  ? 'Update Review'
                  : 'Publish Review'}
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Review List */}
      <div className="mt-6 space-y-4">
        {error && <AlertBanner type="error" message={error} />}

        {loading ? (
          <p className="text-sm text-[#77746C]">Loading reviews...</p>
        ) : reviews.length === 0 ? (
          <p className="border border-dashed border-[#DED8CA] bg-[#FAF8F4] px-5 py-6 text-center text-sm text-[#77746C]">
            No reviews have been submitted for this residence yet.
          </p>
        ) : (
          <div className="divide-y divide-[#EBE6DC] border-y border-[#EBE6DC]">
            {reviews.map((item) => (
              <article key={item._id} className="py-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-[#181A1C]">
                        {item.authorName}
                      </p>
                      {item.isMine && (
                        <span className="rounded-[2px] bg-[#F6EFE2] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#72541D]">
                          Your Review
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="flex items-center gap-0.5 text-[#B38B41]">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <StarIcon key={s} filled={s <= item.rating} className="h-3.5 w-3.5" />
                        ))}
                      </div>
                      <span className="text-xs text-[#77746C]">
                        {formatDate(item.createdAt)}
                      </span>
                    </div>
                  </div>

                  {(item.isMine || isAdmin) && (
                    <div className="flex items-center gap-1.5">
                      {item.isMine && (
                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          aria-label="Edit your review"
                          className="rounded-[2px] border border-[#DED8CA] bg-white p-1.5 text-[#57595D] hover:border-[#181A1C] hover:text-[#181A1C]"
                        >
                          <EditIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label="Delete review"
                        className="rounded-[2px] border border-[#DED8CA] bg-white p-1.5 text-[#9B2219] hover:border-[#9B2219] hover:bg-red-50"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#57595D]">{item.comment}</p>
              </article>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="pt-2">
            <Pagination
              page={page}
              totalPages={totalPages}
              totalItems={summary.reviewCount}
              itemLabel="reviews"
              onPageChange={setPage}
            />
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Remove Review"
        message="Are you sure you want to permanently remove this review?"
        confirmLabel="Remove Review"
        loading={deleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
