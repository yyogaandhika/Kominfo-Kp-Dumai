import React, { useState, useEffect } from 'react'
import { CheckCircle2, Building2, Calendar, FileText, Info } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { humanizeText } from '@/utils/displayText'

export function ApplyPolicyModal({
  isOpen,
  onClose,
  recommendation,
  onConfirmApply,
  isLoading = false,
}) {
  const [instruksi, setInstruksi] = useState('')
  const [opd, setOpd] = useState('')
  const [targetMulai, setTargetMulai] = useState('')
  const [catatan, setCatatan] = useState('')

  useEffect(() => {
    if (recommendation) {
      setInstruksi('')
      setOpd(humanizeText(recommendation.opd) || '')
      setTargetMulai(humanizeText(recommendation.targetWaktu) || 'Triwulan Berjalan')
      setCatatan('')
    }
  }, [recommendation])

  if (!recommendation) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    onConfirmApply({
      instruksi: instruksi.trim(),
      opd: opd.trim(),
      targetMulai: targetMulai.trim(),
      catatan: catatan.trim(),
    })
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isLoading) onClose()
      }}
      title="Terapkan Rekomendasi Kebijakan"
      description="Catat tindak lanjut penerapan rekomendasi untuk perangkat daerah terkait"
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Selected Policy Banner */}
        <div className="p-3.5 bg-blue-50/70 border border-blue-200/80 rounded-xl space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-2xs font-bold text-primary uppercase tracking-wider bg-blue-100/80 px-2 py-0.5 rounded">
              {humanizeText(recommendation.kategori || recommendation.sektor)}
            </span>
            <Badge variant="danger" size="sm">
              Prioritas {recommendation.prioritas}
            </Badge>
          </div>
          <h4 className="text-sm font-bold text-gray-900 leading-snug">
            {humanizeText(recommendation.judul)}
          </h4>
          <p className="text-xs text-gray-600 leading-relaxed line-clamp-2">
            {humanizeText(recommendation.deskripsi)}
          </p>
        </div>

        {/* Form Fields */}
        <div className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Nomor Referensi / Nota Dinas <span className="font-normal text-gray-400">(opsional)</span>
            </label>
            <div className="relative">
              <FileText className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={instruksi}
                onChange={(e) => setInstruksi(e.target.value)}
                placeholder="cth. 400/BAPPEDA/2026"
                className="w-full pl-9 pr-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                OPD Pelaksana
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={opd}
                  onChange={(e) => setOpd(e.target.value)}
                  placeholder="Nama dinas / OPD terkait"
                  className="w-full pl-9 pr-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                Jadwal Pelaksanaan
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={targetMulai}
                  onChange={(e) => setTargetMulai(e.target.value)}
                  placeholder="cth. Triwulan Berjalan"
                  className="w-full pl-9 pr-3 py-2 text-xs text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Catatan Tindak Lanjut <span className="font-normal text-gray-400">(opsional)</span>
            </label>
            <textarea
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Tuliskan arahan tindak lanjut atau rincian pelaksanaan..."
              className="w-full p-2.5 text-xs text-gray-900 placeholder:text-gray-400 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-primary leading-relaxed shadow-2xs"
            />
          </div>
        </div>

        {/* Info */}
        <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-blue-50/80 border border-blue-200/80 text-blue-900 text-xs">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <span className="leading-snug">
            Status rekomendasi akan diperbarui menjadi <strong className="font-semibold text-blue-950">Diterapkan</strong> dan seluruh rincian di atas disimpan ke catatan tindak lanjut di basis data.
          </span>
        </div>

        {/* Action Buttons */}
        <div className="pt-2 border-t border-gray-100 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
            className="text-xs font-medium px-3.5 py-2 rounded-lg"
          >
            Batal
          </Button>

          <Button
            type="submit"
            variant="primary"
            size="sm"
            loading={isLoading}
            disabled={isLoading}
            leftIcon={CheckCircle2}
            className="text-xs font-semibold px-4 py-2 rounded-lg shadow-2xs hover:shadow-xs transition-all duration-150"
          >
            Konfirmasi & Terapkan Kebijakan
          </Button>
        </div>
      </form>
    </Modal>
  )
}
