import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, CheckCircle2, Globe, X } from 'lucide-react';
import { api, formatBytes, ModelVersionDTO } from '../../lib/api';
import { Product3DViewer } from '../../components/three/Product3DViewer';

interface Admin3DAssetRow {
  id: number;
  productId: number;
  productName: string;
  productSlug: string;
  modelKey: string;
  publishedVersionId: number | null;
  primaryFormat: string;
  arReady: boolean;
  hotspotCount: number;
  versions: ModelVersionDTO[];
}

export function Admin3DAssetsPage() {
  const queryClient = useQueryClient();
  const [previewTarget, setPreviewTarget] = useState<{
    productName: string;
    modelKey: string;
    version: ModelVersionDTO;
  } | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{ assets: Admin3DAssetRow[] }>({
    queryKey: ['admin-3d-assets'],
    queryFn: async () => (await api.get('/admin/3d-assets')).data,
  });

  const approveMutation = useMutation({
    mutationFn: async (versionId: number) =>
      (await api.post(`/admin/3d-assets/versions/${versionId}/approve`)).data,
    onSuccess: (res) => {
      setStatusBanner(`Model version v${res.version.versionNumber} approved for publication.`);
      void queryClient.invalidateQueries({ queryKey: ['admin-3d-assets'] });
    },
  });

  const publishMutation = useMutation({
    mutationFn: async (versionId: number) =>
      (await api.post(`/admin/3d-assets/versions/${versionId}/publish`)).data,
    onSuccess: (res) => {
      setStatusBanner(
        `Model version v${res.version.versionNumber} is now live on the storefront.`
      );
      void queryClient.invalidateQueries({ queryKey: ['admin-3d-assets'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Publish failed.';
      setStatusBanner(msg);
    },
  });

  if (isLoading) {
    return <div className="h-72 rounded-xl bg-[#EFEFEA] animate-pulse" />;
  }

  const assets = data?.assets || [];

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-[#E4E4E0]">
        <p className="text-xs text-[#5A5D5A]">
          Versioned GLB / LOD / USDZ Governance · Explicit Approval Required Before Publish
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-[#141514] mt-1">
          3D Assets & Model Versions
        </h1>
      </div>

      {statusBanner && (
        <div className="bg-[#F4F8F7] border border-[#1F4E46]/30 text-[#1F4E46] rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between">
          <span>{statusBanner}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="space-y-6">
        {assets.map((asset) => (
          <section
            key={asset.id}
            className="bg-white rounded-xl border border-[#E4E4E0] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E4E4E0] flex flex-wrap items-center justify-between gap-3 bg-[#FAFAF8]">
              <div>
                <h2 className="text-base font-semibold text-[#141514]">{asset.productName}</h2>
                <p className="text-xs text-[#5A5D5A] font-mono mt-0.5">
                  Format {asset.primaryFormat} · {asset.arReady ? 'AR USDZ Ready' : 'Web Only'} ·{' '}
                  {asset.hotspotCount} interactive hotspots
                </p>
              </div>
              <span className="text-xs font-mono text-[#1F4E46]">
                {asset.publishedVersionId
                  ? `Published Version ID #${asset.publishedVersionId}`
                  : 'No version published yet'}
              </span>
            </div>

            {asset.versions.length === 0 ? (
              <p className="p-6 text-xs text-[#5A5D5A]">
                No model versions generated yet. Launch a reconstruction job to create Version 1.
              </p>
            ) : (
              <div className="divide-y divide-[#EFEFEA]">
                {asset.versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5 text-sm">
                        <span className="font-mono font-bold text-[#141514]">
                          v{ver.versionNumber}
                        </span>
                        <span className="font-medium text-[#141514]">{ver.label}</span>
                        <span className="text-xs text-[#5A5D5A]">·</span>
                        <span
                          className={`text-xs font-mono font-semibold ${
                            ver.status === 'PUBLISHED'
                              ? 'text-[#1F4E46]'
                              : ver.status === 'READY_FOR_REVIEW'
                                ? 'text-amber-700'
                                : 'text-[#5A5D5A]'
                          }`}
                        >
                          {ver.status}
                        </span>
                      </div>

                      <p className="text-xs font-mono tabular-nums text-[#5A5D5A]">
                        LOD0 {ver.polyCountLod0.toLocaleString()} · LOD1{' '}
                        {ver.polyCountLod1.toLocaleString()} · LOD2{' '}
                        {ver.polyCountLod2.toLocaleString()} tris · {formatBytes(ver.fileSizeBytes)}{' '}
                        · {ver.textureResolution}
                      </p>
                      {ver.optimizationNotes && (
                        <p className="text-xs text-[#5A5D5A]">{ver.optimizationNotes}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewTarget({
                            productName: asset.productName,
                            modelKey: asset.modelKey,
                            version: ver,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg border border-[#E4E4E0] text-xs font-medium text-[#141514] hover:bg-[#F5F5F2] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>3D Preview</span>
                      </button>

                      {(ver.status === 'DRAFT' || ver.status === 'READY_FOR_REVIEW') && (
                        <button
                          type="button"
                          disabled={approveMutation.isPending}
                          onClick={() => approveMutation.mutate(ver.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#141514] text-white text-xs font-medium hover:bg-[#1F4E46] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve QA</span>
                        </button>
                      )}

                      {ver.status === 'APPROVED' && (
                        <button
                          type="button"
                          disabled={publishMutation.isPending}
                          onClick={() => publishMutation.mutate(ver.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#1F4E46] text-white text-xs font-medium hover:bg-[#173B35] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>Publish to Storefront</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      {/* Live 3D QA Preview Modal */}
      {previewTarget && (
        <div className="fixed inset-0 z-50 bg-[#141514]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E4E4E0] max-w-4xl w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-mono text-[#1F4E46]">
                  QA Inspection · v{previewTarget.version.versionNumber} ({previewTarget.version.status})
                </p>
                <h3 className="text-base font-bold text-[#141514]">
                  {previewTarget.productName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                className="p-2 rounded-lg hover:bg-[#F5F5F2]"
                aria-label="Close 3D preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <Product3DViewer
              modelKey={previewTarget.modelKey}
              productName={`${previewTarget.productName} (v${previewTarget.version.versionNumber})`}
              variantConfig={{
                primaryHex: '#7A7E7B',
                accentHex: '#C2A35B',
                metalness: 0.8,
                roughness: 0.34,
                scale: 1.0,
              }}
              glbUrl={previewTarget.version.glbUrl}
              heightClass="h-[460px]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
