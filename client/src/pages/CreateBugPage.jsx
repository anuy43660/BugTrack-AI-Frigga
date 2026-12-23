import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Loader2, Upload, X } from 'lucide-react';
import { bugsApi, projectsApi } from '../api/endpoints';
import { getErrorMessage } from '../api/client';

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const createBugSchema = z.object({
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(180),
  project: z.string().min(1, 'Select a project'),
  affectedModule: z.string().trim().min(2, 'Specify the affected module').max(120),
  severity: z.enum(['Critical', 'High', 'Medium', 'Low']),
  description: z.string().trim().min(10, 'Provide at least 10 characters of context').max(5000),
  reproductionSteps: z.string().trim().min(5, 'Add steps to reproduce').max(4000),
  expectedResult: z.string().trim().min(3, 'Describe expected behaviour').max(2000),
  actualResult: z.string().trim().min(3, 'Describe actual behaviour').max(2000),
  browser: z.string().trim().max(100).optional(),
  operatingSystem: z.string().trim().max(100).optional(),
  environment: z.string().trim().max(80).optional(),
  consoleLogs: z.string().max(12000).optional(),
  apiErrorDetails: z.string().max(12000).optional(),
});

export function CreateBugPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [screenshots, setScreenshots] = useState([]);
  const screenshotsRef = useRef([]);
  const [uploadError, setUploadError] = useState('');
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    screenshotsRef.current = screenshots;
  }, [screenshots]);

  useEffect(() => {
    return () => {
      screenshotsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const { data: projects = [] } = useQuery({
    queryKey: ['projects', { status: 'ACTIVE' }],
    queryFn: () => projectsApi.list({ status: 'ACTIVE' }),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createBugSchema),
    defaultValues: {
      project: searchParams.get('project') || '',
      severity: 'Medium',
      environment: 'Staging',
    },
  });

  const createMutation = useMutation({
    mutationFn: (formData) => bugsApi.create(formData),
    onSuccess: (bug) => {
      queryClient.invalidateQueries({ queryKey: ['bugs'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-analytics'] });
      navigate(`/bugs/${bug._id}`);
    },
    onError: (err) => setSubmitError(getErrorMessage(err)),
  });

  const handleFilesSelected = (e) => {
    setUploadError('');
    const chosen = Array.from(e.target.files || []);
    if (screenshots.length + chosen.length > MAX_FILES) {
      setUploadError(`You can upload up to ${MAX_FILES} screenshots per bug report.`);
      return;
    }

    const next = [];
    for (const file of chosen) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setUploadError(`"${file.name}" is unsupported. Only PNG, JPG, and WEBP images are allowed.`);
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setUploadError(`"${file.name}" exceeds the 5MB file size limit.`);
        return;
      }
      next.push({
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    setScreenshots((prev) => [...prev, ...next]);
    e.target.value = '';
  };

  const removeScreenshot = (idx) => {
    setScreenshots((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const onSubmit = (values) => {
    setSubmitError('');
    const formData = new FormData();
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(key, value);
      }
    });
    screenshots.forEach((item) => {
      formData.append('screenshots', item.file);
    });
    createMutation.mutate(formData);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link
          to="/bugs"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Bugs</span>
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-slate-900">Report a New Bug</h1>
        <p className="mt-1 text-sm text-slate-500">
          Provide reproduction steps, logs, and screenshots so developers and AI investigation have clear evidence.
        </p>
      </div>

      {submitError && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <div className="card space-y-4 p-6">
          <h2 className="text-sm font-semibold text-slate-900">Core Details</h2>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Bug Title *</label>
            <input
              type="text"
              placeholder="e.g., Checkout button stays disabled after applying expired promo code"
              className="input-field"
              {...register('title')}
            />
            {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title.message}</p>}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Project *</label>
              <select className="input-field" {...register('project')}>
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.projectKey} — {p.name}
                  </option>
                ))}
              </select>
              {errors.project && (
                <p className="mt-1 text-xs text-red-600">{errors.project.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Affected Module *</label>
              <input
                type="text"
                placeholder="e.g., Checkout Form, Auth Gateway"
                className="input-field"
                {...register('affectedModule')}
              />
              {errors.affectedModule && (
                <p className="mt-1 text-xs text-red-600">{errors.affectedModule.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Severity *</label>
              <select className="input-field" {...register('severity')}>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Description *</label>
            <textarea
              rows={3}
              placeholder="Summarize what broke, who is impacted, and any relevant user context..."
              className="input-field"
              {...register('description')}
            />
            {errors.description && (
              <p className="mt-1 text-xs text-red-600">{errors.description.message}</p>
            )}
          </div>
        </div>

        <div className="card space-y-4 p-6">
          <h2 className="text-sm font-semibold text-slate-900">Reproduction & Behaviour</h2>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Steps to Reproduce *
            </label>
            <textarea
              rows={4}
              placeholder={'1. Navigate to /checkout\n2. Enter promo code EXPIRED10\n3. Click Apply'}
              className="input-field"
              {...register('reproductionSteps')}
            />
            {errors.reproductionSteps && (
              <p className="mt-1 text-xs text-red-600">{errors.reproductionSteps.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Expected Result *</label>
              <textarea
                rows={3}
                placeholder="What should happen?"
                className="input-field"
                {...register('expectedResult')}
              />
              {errors.expectedResult && (
                <p className="mt-1 text-xs text-red-600">{errors.expectedResult.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Actual Result *</label>
              <textarea
                rows={3}
                placeholder="What actually happened?"
                className="input-field"
                {...register('actualResult')}
              />
              {errors.actualResult && (
                <p className="mt-1 text-xs text-red-600">{errors.actualResult.message}</p>
              )}
            </div>
          </div>
        </div>

        <div className="card space-y-4 p-6">
          <h2 className="text-sm font-semibold text-slate-900">Environment & Diagnostic Evidence</h2>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Browser</label>
              <input
                type="text"
                placeholder="Chrome 131"
                className="input-field"
                {...register('browser')}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Operating System</label>
              <input
                type="text"
                placeholder="Windows 11 / macOS 15"
                className="input-field"
                {...register('operatingSystem')}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Environment</label>
              <select className="input-field" {...register('environment')}>
                <option value="Production">Production</option>
                <option value="Staging">Staging</option>
                <option value="QA">QA</option>
                <option value="Development">Development</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Browser Console Logs
            </label>
            <textarea
              rows={3}
              placeholder="Paste relevant stack traces or console errors..."
              className="input-field font-mono text-xs"
              {...register('consoleLogs')}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              API Error Details
            </label>
            <textarea
              rows={3}
              placeholder='e.g., POST /api/checkout/apply-promo -> 422 {"code":"PROMO_EXPIRED"}'
              className="input-field font-mono text-xs"
              {...register('apiErrorDetails')}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Screenshots (PNG, JPG, WEBP · Max {MAX_FILES} files, 5MB each)
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center hover:bg-slate-100">
              <Upload className="h-5 w-5 text-slate-400" />
              <span className="mt-2 text-xs font-medium text-slate-700">
                Click to attach screenshots
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500">
                Screenshots are included in authorized AI multimodal analysis
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
            </label>

            {uploadError && <p className="mt-2 text-xs text-red-600">{uploadError}</p>}

            {screenshots.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {screenshots.map((item, idx) => (
                  <div
                    key={item.previewUrl}
                    className="relative overflow-hidden rounded-md border border-slate-200 bg-white"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-28 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removeScreenshot(idx)}
                      className="absolute right-1.5 top-1.5 rounded-full bg-slate-900/80 p-1 text-white hover:bg-slate-900"
                      aria-label="Remove screenshot"
                    >
                      <X className="h-3 w-3" />
                    </button>
                    <p className="truncate border-t border-slate-100 px-2 py-1 text-[11px] text-slate-600">
                      {item.file.name}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <Link to="/bugs" className="btn-secondary">
            Cancel
          </Link>
          <button type="submit" disabled={createMutation.isPending} className="btn-primary">
            {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Submit Bug Report</span>
          </button>
        </div>
      </form>
    </div>
  );
}
