import { queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api'

export interface ImportJob {
  id: string; fileName: string; fileHash: string; mode: 'add' | 'set'; createMissing: boolean
  totalRows: number; chunkSize: number; receivedChunks: number[]; committedChunks: number[]
  status: 'uploading' | 'ready' | 'committing' | 'done' | 'failed' | 'expired' | 'undone'; summary?: { applied: number } | null
  createdAt: string; updatedAt: string
}
export interface ChunkResult {
  staged: number; errors: { row: number; message: string }[]; receivedChunks: number[]
  creates: { blocks: string[]; floors: string[]; areas: string[]; categories: string[] }
}

export const importJobsQuery = queryOptions({ queryKey: ['import', 'jobs'], queryFn: () => api<ImportJob[]>('/import/jobs') })
