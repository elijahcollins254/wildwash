'use client';

import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';

type RatingDetails = {
  title: string;
  rating: number | null;
  feedback: string;
};

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || '';

async function requestRating(token: string, method: 'GET' | 'POST', payload?: { rating: number; feedback: string }) {
  const response = await fetch(
    `${API_BASE}/orders/scheduled/rating/${encodeURIComponent(token)}/`,
    {
      method,
      cache: 'no-store',
      credentials: 'omit',
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.detail || 'Unable to access this rating link.');
  }
  return result;
}

export default function ScheduleRatingPage() {
  const { token } = useParams<{ token: string }>();
  const [details, setDetails] = useState<RatingDetails | null>(null);
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    requestRating(token, 'GET')
      .then((response: unknown) => {
        if (!response || typeof response !== 'object') {
          throw new Error('The rating request returned invalid details.');
        }
        const data = response as Record<string, unknown>;
        if (
          typeof data.title !== 'string' ||
          !(typeof data.rating === 'number' || data.rating === null) ||
          typeof data.feedback !== 'string'
        ) {
          throw new Error('The rating request returned invalid details.');
        }
        if (!active) return;
        setDetails({ title: data.title, rating: data.rating, feedback: data.feedback });
        setRating(data.rating ?? 0);
        setFeedback(data.feedback);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Unable to load this rating request.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  async function submitRating(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');
    if (rating < 1 || rating > 5) {
      setError('Please choose a rating from 1 to 5 stars.');
      return;
    }

    setSubmitting(true);
    try {
      await requestRating(token, 'POST', { rating, feedback: feedback.trim() });
      setSuccess('Thank you! Your feedback has been received.');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to submit your feedback.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-5 text-slate-900 sm:px-5 sm:py-10">
      <section className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-7">
        <h1 className="text-xl font-bold sm:text-2xl">How was our service?</h1>
        <p className="mt-1 text-sm text-slate-600">
          {details?.title ? `Your ${details.title} service` : 'Your Wildwash service'}
        </p>

        {loading ? (
          <p className="mt-6 text-sm text-slate-600">Loading…</p>
        ) : error && !details ? (
          <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        ) : (
          <form onSubmit={submitRating} className="mt-5 space-y-4">
            <fieldset disabled={submitting}>
              <legend className="text-sm font-semibold">Tap a star to rate your service</legend>
              <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Service rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                    onClick={() => setRating(value)}
                    className={`rounded-lg px-1.5 py-0.5 text-4xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 ${
                      value <= rating ? 'text-amber-400' : 'text-slate-300'
                    }`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </fieldset>

            <label htmlFor="service-feedback" className="block text-sm font-semibold">
              Leave a comment, opinion, or complaint
              <span className="ml-1 font-normal text-slate-500">(optional)</span>
              <textarea
                id="service-feedback"
                value={feedback}
                onChange={(event) => setFeedback(event.target.value)}
                maxLength={1000}
                rows={3}
                disabled={submitting}
                placeholder="Tell us what went well or what we can improve."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-200 disabled:bg-slate-100"
              />
              <span className="mt-1 block text-right text-xs font-normal text-slate-500">
                {feedback.length}/1000
              </span>
            </label>

            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            {success && <p role="status" className="text-sm font-medium text-emerald-700">{success}</p>}

            <button
              type="submit"
              disabled={submitting || rating === 0}
              className="w-full rounded-lg bg-red-600 px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Sending…' : details?.rating ? 'Update feedback' : 'Send feedback'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
