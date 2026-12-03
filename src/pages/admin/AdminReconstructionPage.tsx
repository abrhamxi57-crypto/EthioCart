import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, Play, XCircle, CheckCircle2, FileCode2 } from 'lucide-react';
import { api, formatBytes } from '../../lib/api';

const ACTIVE_STATUSES = new Set([
  'UPLOADED',
  'VALIDATING',
  'QUEUED',
  'PROCESSING',
  'POST_PROCESSING',
  'OPTIMIZING',
]);

export function AdminReconstructionPage() {
  const queryClient = useQueryClient();
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [provider, setProvider] = useState<'PHOTOGRAMMETRY' | 'EXISTING_MODEL' | 'FUTURE_NEURAL'>(
    'PHOTOGRAMMETRY'
  );
  const [files, setFiles] = useState<FileList | null>(null);
  const [useStudioBatch, setUseStudioBatch] = useState(true);
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [formFeedback, setFormFeedback] = useState<string | null>(null);

  const { data: productsData } = useQuery({
    queryKey: ['admin-products-list'],
    queryFn: async () => (await api.get('/admin/products')).data,
  });

  const { data: jobsData } = useQuery({
    queryKey: ['admin-recon-jobs'],
    queryFn: async () => (await api.get('/admin/reconstruction/jobs')).data,
    refetchInterval: (query) => {
      const jobs = (query.state.data as { jobs?: { status: string }[] })?.jobs || [];
      return jobs.some((j) => ACTIVE_STATUSES.has(j.status)) ? 1200 : 8000;
    },
  });

  const { data: jobDetailData } = useQuery({
    queryKey: ['admin-recon-job-detail', selectedJobId],
    queryFn: async () => (await api.get(`/admin/reconstruction/jobs/${selectedJobId}`)).data,
    enabled: Boolean(selectedJobId),
    refetchInterval: (query) => {
      const st = (query.state.data as { job?: { status: string } })?.job?.status;
      return st && ACTIVE_STATUSES.has(st) ? 1200 : false;
    },
  });

  const createJobMutation = useMutation({
    mutationFn: async () => {
      const productId = selectedProductId || String(productsData?.products?.[0]?.id || '');
      const fd = new FormData();
      fd.append('productId', productId);
      fd.append('provider', provider);
      if (files && files.length > 0) {
        Array.from(files).forEach((f) => fd.append('files', f));
      } else if (useStudioBatch) {
        fd.append('useStudioCaptureSet', 'true');
      }
      return (await api.post('/admin/reconstruction/jobs', fd)).data;
    },
    onSuccess: (res) => {
      setFiles(null);
      setSelectedJobId(res.job.id);
      setFormFeedback(
        `Job #${res.job.id} queued asynchronously. Monitor live stage progression below.`
      );
      void queryClient.invalidateQueries({ queryKey: ['admin-recon-jobs'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Could not launch reconstruction job.';
      setFormFeedback(msg);
    },
  });

  const cancelJobMutation = useMutation({
    mutationFn: async (jobId: number) =>
      (await api.post(`/admin/reconstruction/jobs/${jobId}/cancel`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-recon-jobs'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-recon-job-detail', selectedJobId] });
    },
  });

  const productList = productsData?.products || [];
  const jobsList = jobsData?.jobs || [];
  const detailJob = jobDetailData?.job;

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#E4E4E0]">
        <p className="text-xs text-[#5A5D5A]">
          Decoupled Worker Pipeline · Capture → Validation → Mesh → Optimization → Draft Version
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-[#141514] mt-1">
          3D Reconstruction Pipeline
        </h1>
      </div>

      {/* Launch New Reconstruction Job */}
      <section className="bg-white rounded-xl border border-[#E4E4E0] p-6">
        <h2 className="text-base font-semibold text-[#141514] mb-4">
          Start Reconstruction / Model Optimization Job
        </h2>

        <form
          className="grid grid-cols-1 md:grid-cols-12 gap-5 items-end"
          onSubmit={(e) => {
            e.preventDefault();
            setFormFeedback(null);
            createJobMutation.mutate();
          }}
        >
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1.5">
              Target Product
            </label>
            <select
              value={selectedProductId || String(productList[0]?.id || '')}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm border border-[#E4E4E0] rounded-lg bg-white"
            >
              {productList.map((p: { id: number; name: string; skuPrefix: string }) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.skuPrefix})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1.5">
              Reconstruction Engine Provider
            </label>
            <select
              value={provider}
              onChange={(e) =>
                setProvider(e.target.value as 'PHOTOGRAMMETRY' | 'EXISTING_MODEL' | 'FUTURE_NEURAL')
              }
              className="w-full px-3 py-2.5 text-sm border border-[#E4E4E0] rounded-lg bg-white"
            >
              <option value="PHOTOGRAMMETRY">PhotogrammetryProvider (Multi-View SfM + MVS)</option>
              <option value="EXISTING_MODEL">ExistingModelProcessor (GLB/GLTF Validator & LOD)</option>
              <option value="FUTURE_NEURAL">NeuralRadianceProvider (Specular Surface Field)</option>
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-[#5A5D5A] mb-1.5">
              Upload Capture Photos (.jpg/.png/.webp) or .glb
            </label>
            <label className="flex items-center gap-2 px-3 py-2 text-xs border border-dashed border-[#C7C7C0] rounded-lg bg-[#F7F7F5] cursor-pointer hover:border-[#1F4E46]">
              <Upload className="w-4 h-4 text-[#1F4E46] shrink-0" />
              <span className="truncate text-[#141514]">
                {files && files.length > 0
                  ? `${files.length} file(s) selected`
                  : 'Choose files or use studio turntable set'}
              </span>
              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.glb,.gltf,.usdz"
                onChange={(e) => setFiles(e.target.files)}
                className="hidden"
              />
            </label>
          </div>

          <div className="md:col-span-8 flex items-center gap-3 text-xs text-[#5A5D5A]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={useStudioBatch}
                onChange={(e) => setUseStudioBatch(e.target.checked)}
                className="accent-[#1F4E46]"
              />
              <span>
                Use calibrated Addis Ababa studio turntable capture batch if no local files are attached
              </span>
            </label>
          </div>

          <div className="md:col-span-4 flex justify-end">
            <button
              type="submit"
              disabled={createJobMutation.isPending}
              className="w-full px-5 py-2.5 rounded-lg bg-[#1F4E46] text-white text-sm font-medium hover:bg-[#173B35] inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>
                {createJobMutation.isPending ? 'Dispatching Job…' : 'Launch Async Worker Job'}
              </span>
            </button>
          </div>
        </form>

        {formFeedback && (
          <p className="text-xs font-medium text-[#1F4E46] mt-4 pt-3 border-t border-[#EFEFEA]">
            {formFeedback}
          </p>
        )}
      </section>

      {/* Jobs Queue & Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 bg-white rounded-xl border border-[#E4E4E0] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4E4E0] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#141514]">
              Reconstruction Job Queue ({jobsList.length})
            </h2>
            <span className="text-xs text-[#5A5D5A]">Click a job to inspect inputs & LODs</span>
          </div>

          <div className="divide-y divide-[#EFEFEA]">
            {jobsList.map(
              (job: {
                id: number;
                productName: string;
                provider: string;
                status: string;
                progressPct: number;
                stageMessage: string;
                qualityScore: number | null;
                generatedVersionId: number | null;
                createdAt: string;
              }) => {
                const isRunning = ACTIVE_STATUSES.has(job.status);
                return (
                  <div
                    key={job.id}
                    onClick={() => setSelectedJobId(job.id)}
                    className={`p-4 cursor-pointer transition-colors ${
                      selectedJobId === job.id ? 'bg-[#F4F8F7]' : 'hover:bg-[#FAFAF8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#141514] truncate">
                          Job #{job.id} · {job.productName}
                        </p>
                        <p className="text-xs text-[#5A5D5A] mt-0.5">
                          {job.provider} · {job.stageMessage}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-xs font-mono font-medium ${
                            job.status === 'COMPLETED'
                              ? 'text-[#1F4E46]'
                              : job.status === 'FAILED' || job.status === 'CANCELLED'
                                ? 'text-red-700'
                                : 'text-[#141514]'
                          }`}
                        >
                          {job.status}
                        </span>
                        {isRunning && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              cancelJobMutation.mutate(job.id);
                            }}
                            className="text-red-700 hover:underline text-xs inline-flex items-center gap-1"
                            title="Cancel job"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex-1 h-1.5 bg-[#EFEFEA] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            job.status === 'FAILED' || job.status === 'CANCELLED'
                              ? 'bg-red-600'
                              : 'bg-[#1F4E46]'
                          }`}
                          style={{ width: `${job.progressPct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[#5A5D5A] w-10 text-right">
                        {job.progressPct}%
                      </span>
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </section>

        {/* Job Provenance Detail Inspector */}
        <section className="xl:col-span-5 bg-white rounded-xl border border-[#E4E4E0] p-6">
          {!detailJob ? (
            <div className="py-12 text-center text-xs text-[#5A5D5A]">
              Select any reconstruction job from the queue to inspect validated input files, generated LOD0–LOD2 artifacts, and quality scores.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-[#1F4E46]">{detailJob.status}</p>
                  <h3 className="text-base font-bold text-[#141514] mt-0.5">
                    Job #{detailJob.id} — {detailJob.productName}
                  </h3>
                </div>
                {detailJob.qualityScore && (
                  <span className="text-xs font-mono tabular-nums text-[#141514] font-semibold">
                    QA {detailJob.qualityScore}/100
                  </span>
                )}
              </div>

              <div className="text-xs text-[#5A5D5A] bg-[#F7F7F5] rounded-lg border border-[#E4E4E0] p-3.5 font-mono space-y-1">
                <p>Provider: {detailJob.provider}</p>
                <p className="truncate">Inputs: {detailJob.inputAssetLocation}</p>
                {detailJob.outputAssetLocation && (
                  <p className="truncate">Outputs: {detailJob.outputAssetLocation}</p>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-[#141514] mb-2">
                  Validated Capture Inputs ({detailJob.inputs?.length || 0})
                </h4>
                <ul className="divide-y divide-[#EFEFEA] text-xs">
                  {detailJob.inputs?.map(
                    (inp: {
                      id: number;
                      fileName: string;
                      mimeType: string;
                      fileSizeBytes: number;
                      validationStatus: string;
                    }) => (
                      <li key={inp.id} className="py-2 flex justify-between gap-2">
                        <span className="font-mono truncate text-[#141514]">{inp.fileName}</span>
                        <span className="font-mono tabular-nums text-[#5A5D5A] shrink-0">
                          {formatBytes(inp.fileSizeBytes)} · {inp.validationStatus}
                        </span>
                      </li>
                    )
                  )}
                </ul>
              </div>

              {detailJob.outputs?.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-[#141514] mb-2 flex items-center gap-1.5">
                    <FileCode2 className="w-3.5 h-3.5 text-[#1F4E46]" />
                    <span>Generated 3D Artifacts ({detailJob.outputs.length})</span>
                  </h4>
                  <ul className="divide-y divide-[#EFEFEA] text-xs">
                    {detailJob.outputs.map(
                      (out: {
                        id: number;
                        assetType: string;
                        format: string;
                        fileSizeBytes: number;
                        polyCount: number;
                      }) => (
                        <li key={out.id} className="py-2 flex justify-between gap-2">
                          <span className="font-mono font-medium text-[#141514]">
                            {out.assetType} ({out.format})
                          </span>
                          <span className="font-mono tabular-nums text-[#5A5D5A]">
                            {out.polyCount.toLocaleString()} tris · {formatBytes(out.fileSizeBytes)}
                          </span>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              )}

              {detailJob.status === 'COMPLETED' && (
                <div className="pt-3 border-t border-[#E4E4E0] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#1F4E46] inline-flex items-center gap-1.5 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Draft version held for approval</span>
                  </span>
                  <Link
                    to="/admin/3d-assets"
                    className="px-3.5 py-2 rounded-lg bg-[#141514] text-white text-xs font-medium hover:bg-[#1F4E46]"
                  >
                    Review & Publish →
                  </Link>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
