import React, { useEffect, useState } from 'react';
import { AppLayout } from '../components/Layout.tsx';
import { apiFetch } from '../lib/api.ts';
import { useRouter } from '../lib/router.tsx';
import { useApp } from '../lib/context.tsx';
import type { PatientRecord, PayerRecord, ServiceRecord } from '../shared/types.ts';

interface BootstrapResponse {
  payers: PayerRecord[];
  services: ServiceRecord[];
  patients: PatientRecord[];
}

export function NewCasePage() {
  const { navigate } = useRouter();
  const { showToast } = useApp();
  const [payers, setPayers] = useState<PayerRecord[]>([]);
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [patientId, setPatientId] = useState('');
  const [newName, setNewName] = useState('');
  const [newAge, setNewAge] = useState('42');
  const [newSex, setNewSex] = useState<'F' | 'M' | 'O'>('F');
  const [payerId, setPayerId] = useState('payer-shapla');
  const [serviceId, setServiceId] = useState('chol_bd');
  const [estimate, setEstimate] = useState('85000');
  const [serviceDate, setServiceDate] = useState('2026-12-26');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<BootstrapResponse>('/api/bootstrap')
      .then((res) => {
        setPayers(res.payers);
        setServices(res.services);
        setPatients(res.patients);
        if (res.patients[0]) setPatientId(res.patients[0].id);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const payer = payers.find((p) => p.id === payerId);
  const availableServices = services.filter((s) => (payer ? s.country === payer.country : true));

  useEffect(() => {
    if (availableServices.length > 0 && !availableServices.some((s) => s.id === serviceId)) {
      const next = availableServices[0];
      setServiceId(next.id);
      setEstimate(String(next.default_estimate));
    }
  }, [payerId, availableServices, serviceId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const payload =
        mode === 'existing'
          ? { patient_id: patientId, payer_id: payerId, service_id: serviceId, estimate: Number(estimate), service_date: serviceDate }
          : {
              new_patient_name: newName,
              new_patient_age: Number(newAge),
              new_patient_sex: newSex,
              payer_id: payerId,
              service_id: serviceId,
              estimate: Number(estimate),
              service_date: serviceDate,
            };
      const res = await apiFetch<{ case: { case_code: string } }>('/api/cases', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast(`Case ${res.case.case_code} created with criteria checklist.`);
      navigate(`/app/cases/${res.case.case_code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create case.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppLayout>
      <div className="max-w-2xl">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          F1. Register New Case
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose a synthetic patient, demo payer, and service to generate the rule-versioned criteria checklist. Do not enter real patient names, national IDs, or phone numbers.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          {/* Existing vs New synthetic patient */}
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-2">Patient record (synthetic only)</span>
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode('existing')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  mode === 'existing' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Existing synthetic patient
              </button>
              <button
                type="button"
                onClick={() => setMode('new')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                  mode === 'new' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                New fictional patient
              </button>
            </div>
          </div>

          {mode === 'existing' ? (
            <div>
              <label htmlFor="patient-select" className="block text-xs font-medium text-slate-700 mb-1">
                Synthetic patient
              </label>
              <select
                id="patient-select"
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.synthetic_code} — {p.name} ({p.age}y {p.sex}, {p.region})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="new-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Fictional patient name
                </label>
                <input
                  id="new-name"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Demo Test-Patient"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="new-age" className="block text-xs font-medium text-slate-700 mb-1">Age</label>
                  <input
                    id="new-age"
                    type="number"
                    min={0}
                    max={120}
                    value={newAge}
                    onChange={(e) => setNewAge(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="new-sex" className="block text-xs font-medium text-slate-700 mb-1">Sex</label>
                  <select
                    id="new-sex"
                    value={newSex}
                    onChange={(e) => setNewSex(e.target.value as 'F' | 'M' | 'O')}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm"
                  >
                    <option value="F">F</option>
                    <option value="M">M</option>
                    <option value="O">O</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Payer & Service */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="payer-select" className="block text-xs font-medium text-slate-700 mb-1">
                Payer (fictional demo)
              </label>
              <select
                id="payer-select"
                value={payerId}
                onChange={(e) => setPayerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {payers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.country}, {p.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="service-select" className="block text-xs font-medium text-slate-700 mb-1">
                Service
              </label>
              <select
                id="service-select"
                value={serviceId}
                onChange={(e) => {
                  setServiceId(e.target.value);
                  const found = services.find((s) => s.id === e.target.value);
                  if (found) setEstimate(String(found.default_estimate));
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {availableServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}{s.cpt_code ? ` (CPT ${s.cpt_code})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="estimate-input" className="block text-xs font-medium text-slate-700 mb-1">
                Estimated cost ({payer?.currency || 'BDT'})
              </label>
              <input
                id="estimate-input"
                type="number"
                min={0}
                value={estimate}
                onChange={(e) => setEstimate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="service-date" className="block text-xs font-medium text-slate-700 mb-1">
                Planned service date
              </label>
              <input
                id="service-date"
                type="date"
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-sm font-semibold"
            >
              {submitting ? 'Creating case…' : 'Create case & checklist'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/app')}
              className="px-4 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
