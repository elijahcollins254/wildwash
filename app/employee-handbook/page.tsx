'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { CheckCircle2, LockKeyhole } from 'lucide-react';
import RouteGuard from '@/components/RouteGuard';
import { client } from '@/lib/api/client';
import type { RootState } from '@/redux/store';

const handbookSections = [
  {
    title: '1. Our Standard of Conduct',
    intro: 'Every Wild Wash employee represents the company. Employees are expected to act professionally, respectfully and honestly when interacting with customers, colleagues, suppliers and members of the public.',
    rules: [
      'Treat every customer and colleague with courtesy and respect.',
      'Carry out assigned duties diligently and responsibly.',
      'Follow instructions from authorized supervisors and management.',
      "Protect the company's reputation, equipment, property and confidential information.",
      'Maintain professional behaviour while wearing Wild Wash uniforms or representing the company.',
      'Take responsibility for mistakes and report problems honestly.',
    ],
  },
  {
    title: '2. Attendance, Punctuality and Work Schedules',
    rules: [
      'Report to work at your assigned time and location.',
      "Clock in or confirm attendance using the company's approved attendance system.",
      'If you expect to be late or absent, inform your supervisor as early as possible.',
      'Absence without communication or authorization is unacceptable.',
      'Do not abandon an assigned duty, customer location or shift without approval.',
      'Take breaks at approved times and do not let them interfere with service delivery.',
      'Obtain authorization before swapping shifts or changing assigned schedules.',
    ],
  },
  {
    title: '3. Uniform, Identification and Personal Presentation',
    rules: [
      'Wear the approved Wild Wash uniform while on duty, where one has been issued.',
      'Display company identification when required.',
      'Keep uniforms clean and presentable.',
      'Maintain appropriate personal hygiene.',
      'Do not lend company uniforms or identification to unauthorized persons.',
      "Do not use company uniforms for personal business or activities that could damage the company's reputation.",
    ],
  },
  {
    title: '4. Customer Service and Communication',
    intro: 'Every customer must receive professional, timely and respectful service.',
    rules: [
      'Greet customers politely and communicate clearly.',
      "Confirm the customer's requested service before starting work.",
      'Explain delays, unexpected costs or service limitations to the supervisor before making commitments to the customer.',
      'Never argue with, insult, threaten or intimidate a customer.',
      'Never make promises on behalf of the company without authorization.',
      'Report customer complaints to the appropriate supervisor promptly.',
      "Never disclose a customer's personal information, telephone number, address or service history to unauthorized persons.",
      'Never request personal favours, money or gifts from customers.',
      'Do not use customer relationships to solicit private work outside the company.',
    ],
  },
  {
    title: '5. Customer Property and Workplace Integrity',
    intro: 'Wild Wash employees may be trusted with access to private homes, offices, clothing and personal belongings. This trust must never be abused.',
    rules: [
      'Stealing, taking or damaging customer property is strictly prohibited.',
      'Do not use customer appliances, facilities or belongings without permission.',
      'Do not search through drawers, cupboards, bags or personal belongings without a legitimate service-related reason and authorization.',
      'Do not take photographs or videos inside customer premises without permission and a valid work-related reason.',
      "Do not allow unauthorized individuals into a customer's premises.",
      'Do not use customer information for personal benefit.',
      'Do not conceal damage, missing items or mistakes.',
      'Report lost, damaged or misplaced customer property to a supervisor immediately. Never attempt to conceal an incident.',
    ],
  },
  {
    title: '6. Laundry and Garment Handling Protocol',
    intro: 'Employees assigned to laundry services must follow the approved garment-handling process.',
    rules: [
      'Record and verify garments received from each customer.',
      "Use the company's approved tagging or identification system.",
      'Check garment pockets before processing, following the approved lost-property procedure.',
      'Identify visible stains, tears, missing buttons or existing damage and report them before processing.',
      'Separate garments according to colour, fabric and care instructions.',
      'Use only approved detergents, chemicals and washing procedures.',
      "Do not mix different customers' orders.",
      'Keep customer garments secure throughout collection, washing, drying, ironing, packaging and delivery.',
      'Verify each order against its record before releasing it to a customer or rider.',
      'Report any garment suspected of being damaged during processing immediately.',
    ],
  },
  {
    title: '7. Cleaning and Housekeeping Protocol',
    rules: [
      'Use the correct cleaning products and equipment for each surface.',
      'Follow the approved cleaning checklist for the assigned location.',
      'Protect customer furniture, electronics, flooring and other property.',
      'Place warning signs where wet floors or other hazards exist.',
      'Keep cleaning materials organized and safely stored.',
      'Never mix chemicals unless the manufacturer specifically confirms that the combination is safe.',
      'Never leave chemicals, sharp objects or electrical equipment in unsafe locations.',
      'Conduct a final inspection before declaring the job complete.',
      'Do not leave a job site until the assigned work is complete or a supervisor has authorized your departure.',
    ],
  },
  {
    title: '8. Fumigation and Chemical Safety',
    intro: 'Fumigation and chemical-handling duties require particular care because they can expose employees, customers and the public to serious risks.',
    rules: [
      'Only trained and authorized employees may perform fumigation.',
      'Use the required personal protective equipment (PPE).',
      'Use only company-approved chemicals.',
      'Always follow chemical labels and handling instructions.',
      'Store, transport and dispose of chemicals according to approved safety procedures.',
      'Never mix chemicals without explicit manufacturer approval.',
      'Keep customers, children, pets and unauthorized persons away from treatment areas as required by product instructions.',
      'Follow required ventilation and re-entry procedures before allowing anyone back into a treated area.',
      'Report spills, exposure incidents, suspected poisoning and equipment failures immediately.',
      'Do not perform a task you have not been trained or authorized to undertake.',
    ],
  },
  {
    title: '9. Moving, Delivery and Installation Services',
    rules: [
      'Confirm the assigned job and destination before departure.',
      'Handle customer property carefully.',
      'Use appropriate lifting techniques and equipment.',
      'Protect walls, doors, floors, furniture and other property during movement.',
      'Confirm the condition and quantity of items using the approved inventory procedure.',
      'Obtain customer confirmation where required.',
      'Never use customer equipment or materials for personal purposes.',
      'Report breakages, missing items, accidents or delays immediately.',
      'Complete the assigned job checklist before closing the task.',
      'Only authorized and appropriately licensed employees may operate company vehicles or equipment requiring a licence or special training.',
    ],
  },
  {
    title: '10. Riders, Drivers and Company Transport',
    rules: [
      'Hold the appropriate valid licence for the vehicle you operate.',
      'Observe traffic laws and road-safety requirements.',
      'Wear the required protective equipment.',
      'Keep company vehicles and motorcycles clean and in good condition.',
      'Complete assigned deliveries using the approved delivery process.',
      "Confirm collections and deliveries using the company's designated system.",
      'Never carry unauthorized passengers or goods.',
      'Never use company vehicles for personal errands without authorization.',
      'Report accidents, breakdowns, theft or vehicle damage immediately.',
      'Never operate a company vehicle while under the influence of alcohol or drugs.',
      "Follow the company's vehicle-use and fuel-accountability procedures.",
    ],
  },
  {
    title: '11. Payments, Cash and Company Transactions',
    intro: 'All customer payments and company transactions must follow official Wild Wash payment procedures.',
    rules: [
      'Direct customers to approved company payment channels.',
      'Issue or facilitate official payment confirmation where applicable.',
      'Never divert customer payments into personal accounts.',
      'Never falsify payment records, receipts or job completion records.',
      'Declare and account for cash received on behalf of the company according to company procedure.',
      'Refunds, discounts and price adjustments require the appropriate authorization.',
      'Report suspected fraud, suspicious transactions or payment discrepancies immediately.',
      'Do not conduct unauthorized private transactions using the Wild Wash name, systems or customer relationships.',
    ],
  },
  {
    title: '12. Company Equipment, Tools and Resources',
    rules: [
      'Use company property only for authorized business activities.',
      'Keep equipment clean, secure and in good working condition.',
      'Return tools and materials to their designated storage locations after use.',
      'Report lost, stolen or damaged equipment promptly.',
      'Do not remove company property from authorized premises without approval.',
      'Personal use of company phones, vehicles, internet, accounts or equipment requires authorization.',
      'Do not share company passwords, access codes or account credentials.',
    ],
  },
  {
    title: '13. Confidentiality and Data Protection',
    intro: 'Employees may access confidential company and customer information while performing their duties.',
    rules: [
      'Keep customer names, phone numbers, addresses and booking details confidential.',
      'Use customer information only for legitimate work purposes.',
      'Never share customer information with friends, family or unauthorized third parties.',
      'Never copy, sell or use company customer lists for personal business.',
      'Keep company documents and records secure.',
      'Use only authorized company systems to store or communicate sensitive work information.',
      'Report suspected loss, unauthorized access or disclosure of customer information immediately.',
      'These obligations continue even after an employee leaves Wild Wash.',
    ],
  },
  {
    title: '14. Workplace Behaviour and Discipline',
    intro: 'The following conduct is unacceptable:',
    rules: [
      'Fighting, harassment, bullying, discrimination or intimidation.',
      'Theft, fraud, dishonesty or deliberate falsification of records.',
      'Reporting to work under the influence of alcohol or illegal drugs.',
      'Sleeping during working hours without authorization.',
      'Deliberately refusing reasonable and lawful work instructions.',
      'Unauthorized disclosure of confidential information.',
      'Misuse, theft or deliberate damage of company or customer property.',
      'Soliciting customers for private business using company resources or customer information.',
      'Falsifying attendance, job completion or payment records.',
      'Retaliating against employees who report misconduct or safety concerns.',
      'Report complaints and disciplinary matters to management. They will be handled fairly, consistently and in accordance with applicable employment requirements.',
    ],
  },
  {
    title: '15. Health, Safety and Emergencies',
    intro: 'Every employee has a responsibility to maintain a safe working environment.',
    rules: [
      'Use the required PPE for assigned duties.',
      'Do not operate machinery or equipment without appropriate training.',
      'Keep work areas clean and free from unnecessary hazards.',
      'Report unsafe conditions, injuries and near misses.',
      'Do not attempt repairs on dangerous equipment unless authorized and qualified.',
      'Know the emergency procedures applicable to the assigned workplace or job site.',
      'In an emergency, prioritize human safety and contact the appropriate emergency services where necessary.',
      'Immediately report any situation that could put a customer, colleague or member of the public at risk.',
    ],
  },
  {
    title: '16. Use of Phones, Social Media and Public Communication',
    rules: [
      'Personal phone use must not interfere with assigned duties.',
      'Do not publish customer photographs, videos, addresses or private information without authorization.',
      'Do not use company social media accounts without permission.',
      'Do not make unauthorized statements on behalf of Wild Wash.',
      'Work-related customer communication must take place through approved channels where required.',
      'Do not post false or confidential company information online.',
    ],
  },
  {
    title: '17. Reporting Problems and Incidents',
    intro: 'Employees must promptly report:',
    rules: [
      'Customer complaints or disputes.',
      'Damage to customer or company property.',
      'Missing garments, equipment or other belongings.',
      'Accidents, injuries and near misses.',
      'Suspected theft, fraud or misconduct.',
      'Chemical spills or exposure incidents.',
      'Payment discrepancies.',
      'Unauthorized access to customer or company information.',
      'Any situation that may affect service quality or customer safety.',
      'Submit truthful reports through the designated supervisor or official reporting channel. Do not conceal incidents or alter records to avoid responsibility.',
    ],
  },
  {
    title: '18. Consequences of Violating Company Rules',
    intro: 'Failure to follow these rules may result in corrective or disciplinary action, depending on the nature and seriousness of the incident.',
    rules: [
      'Informal guidance or coaching.',
      'Verbal warning.',
      'Written warning.',
      'Formal investigation and disciplinary hearing where appropriate.',
      'Suspension or other lawful interim measures where justified.',
      'Termination of employment in accordance with applicable employment requirements.',
    ],
    outro: "The company will consider the circumstances, evidence, seriousness of the conduct and any relevant employee response before taking disciplinary action. Nothing in this policy removes rights provided by applicable law or an employee's contract.",
  },
];

type Acknowledgement =
  | { acknowledged: false }
  | {
      acknowledged: true;
      signature_name: string;
      handbook_version: string;
      signed_at: string;
    };

function isAcknowledgement(value: unknown): value is Acknowledgement {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return record.acknowledged === false
    || (
      record.acknowledged === true
      && typeof record.signature_name === 'string'
      && typeof record.handbook_version === 'string'
      && typeof record.signed_at === 'string'
    );
}

function EmployeeHandbook() {
  const user = useSelector((state: RootState) => state.auth.user);
  const [signatureName, setSignatureName] = useState('');
  const [consent, setConsent] = useState(false);
  const [acknowledgement, setAcknowledgement] = useState<Acknowledgement | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const profileName = [user?.first_name, user?.last_name].filter(Boolean).join(' ').trim();
    setSignatureName(profileName || user?.username || '');
  }, [user]);

  useEffect(() => {
    let active = true;
    client.get('/users/employee-handbook/acknowledgement/')
      .then((response: unknown) => {
        if (!isAcknowledgement(response)) {
          throw new Error('The acknowledgement service returned an invalid response.');
        }
        if (active) setAcknowledgement(response);
      })
      .catch((loadError: unknown) => {
        console.error('Unable to load employee handbook acknowledgement.', loadError);
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load your acknowledgement status.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function signHandbook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!consent) {
      setError('Confirm that you have read and agree to follow these rules before signing.');
      return;
    }

    setSubmitting(true);
    try {
      const response: unknown = await client.post(
        '/users/employee-handbook/acknowledgement/',
        { signature_name: signatureName.trim() },
      );
      if (!isAcknowledgement(response) || !response.acknowledged) {
        throw new Error('The acknowledgement service did not confirm your signature.');
      }
      setAcknowledgement(response);
    } catch (submitError: unknown) {
      console.error('Unable to submit employee handbook signature.', submitError);
      setError(submitError instanceof Error ? submitError.message : 'Unable to submit your signature.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 dark:bg-slate-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="rounded-2xl bg-slate-900 p-6 text-white shadow-sm sm:p-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-red-300">Wild Wash</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Employee Rules, Regulations &amp; Operating Protocol</h1>
          <p className="mt-3 text-slate-300">Employee Code of Conduct and Workplace Protocol</p>
          <p className="mt-1 text-sm text-slate-300">Applies to all Wild Wash employees, contractors, riders, cleaners, technicians, supervisors and other authorized personnel.</p>
          <p className="mt-3 text-sm font-medium text-slate-300">Effective date: December 31, 2026</p>
        </header>

        <div className="mt-5 space-y-4">
          {handbookSections.map((section) => (
            <section key={section.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{section.title}</h2>
              {'intro' in section && <p className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-300">{section.intro}</p>}
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-700 dark:text-slate-300">
                {section.rules.map((rule) => <li key={rule}>{rule}</li>)}
              </ul>
              {'outro' in section && <p className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-300">{section.outro}</p>}
            </section>
          ))}
        </div>

        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">19. Employee Acknowledgement</h2>
          <p className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-300">
            I confirm that I have read and understood the Wild Wash Employee Rules, Regulations and Operating Protocol.
            I agree to follow the company&apos;s workplace procedures, safety requirements, customer-service standards and
            instructions issued by authorized management. I understand that failure to comply may result in disciplinary
            action in accordance with company policy and applicable law.
          </p>

          {loading ? (
            <p className="mt-5 text-sm text-slate-500" role="status">Checking your signing status…</p>
          ) : acknowledgement?.acknowledged ? (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
              <p className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                Handbook signed
              </p>
              <p className="mt-2 text-sm">Signed electronically by {acknowledgement.signature_name}.</p>
              <p className="mt-1 text-sm">
                Recorded {new Date(acknowledgement.signed_at).toLocaleString()} · Version {acknowledgement.handbook_version}
              </p>
            </div>
          ) : (
            <form className="mt-5 space-y-4" onSubmit={signHandbook}>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-200">Employee full name (electronic signature)</span>
                <input
                  type="text"
                  autoComplete="name"
                  maxLength={150}
                  required
                  value={signatureName}
                  onChange={(event) => setSignatureName(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-200 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-red-950"
                  placeholder="Type your full name"
                />
              </label>
              <label className="flex items-start gap-3 text-sm leading-6 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  required
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                />
                <span>I confirm that I have read and understood this handbook and agree to follow these rules. I intend my typed name to serve as my electronic signature.</span>
              </label>
              <button
                type="submit"
                disabled={submitting || !signatureName.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LockKeyhole className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Recording signature…' : 'Sign handbook'}
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Your signature and signing time will be securely associated with your staff account.
              </p>
            </form>
          )}
          {error && !loading && acknowledgement?.acknowledged !== true && (
            <p className="mt-4 text-sm font-medium text-red-700 dark:text-red-300" role="alert">{error}</p>
          )}
        </section>

        <footer className="py-8 text-center text-sm font-medium text-slate-500 dark:text-slate-400">
          WILD WASH · Professionalism. Reliability. Quality Service.
        </footer>
      </div>
    </main>
  );
}

export default function EmployeeHandbookPage() {
  return (
    <RouteGuard requireStaff>
      <EmployeeHandbook />
    </RouteGuard>
  );
}
