'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { TeamTool, ToolKeyValue } from '@/lib/types';
import {
  filterTools,
  generateId,
  isSafeDisplayUrl,
  moveItemInList,
  reorderItemInList,
} from '@/lib/team-logic';
import ModalShell from './ModalShell';
import HoverTooltip from './HoverTooltip';

interface ToolsSectionProps {
  tools: TeamTool[];
  onSaveTool: (tool: TeamTool) => void;
  onDeleteTool: (toolId: string) => void;
  onReorderTools: (nextTools: TeamTool[]) => void;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
  onOpenCreateModal: () => void;
  onNotify: (msg: string) => void;
}

export default function ToolsSection({
  tools,
  onSaveTool,
  onDeleteTool,
  onReorderTools,
  createModalOpen,
  onCloseCreateModal,
  onOpenCreateModal,
  onNotify,
}: ToolsSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dragToolId, setDragToolId] = useState<string | null>(null);
  const [dragOverToolId, setDragOverToolId] = useState<string | null>(null);

  // Modal state
  const [editingTool, setEditingTool] = useState<TeamTool | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeamTool | null>(null);

  const filteredTools = useMemo(
    () => filterTools(tools, searchQuery),
    [tools, searchQuery]
  );
  const visibleToolIds = useMemo(
    () => filteredTools.map((t) => t.id),
    [filteredTools]
  );

  const handleMoveTool = (toolId: string, direction: 'up' | 'down') => {
    const next = moveItemInList(tools, toolId, direction, visibleToolIds);
    if (next !== tools) {
      onReorderTools(next);
    }
  };

  const handleDropTool = (targetToolId: string) => {
    if (dragToolId && dragToolId !== targetToolId) {
      const next = reorderItemInList(tools, dragToolId, targetToolId);
      if (next !== tools) {
        onReorderTools(next);
      }
    }
    setDragToolId(null);
    setDragOverToolId(null);
  };

  const isModalOpen = createModalOpen || editingTool !== null;

  const openFreshModal = () => {
    setEditingTool(null);
    onOpenCreateModal();
  };

  const openEditModal = (tool: TeamTool) => {
    setEditingTool(tool);
  };

  const closeModal = () => {
    setEditingTool(null);
    onCloseCreateModal();
  };

  const toggleReveal = (entryId: string) => {
    setRevealedIds((prev) => ({ ...prev, [entryId]: !prev[entryId] }));
  };

  const handleCopy = async (value: string, id: string) => {
    if (!value) return;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        copied = true;
      }
    } catch {
      // Fallback below handles internal HTTP origins where navigator.clipboard is restricted.
    }
    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedId(id);
      onNotify('Copied to clipboard');
      window.setTimeout(
        () => setCopiedId((prev) => (prev === id ? null : prev)),
        1500
      );
    } else {
      onNotify('Could not copy automatically');
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact search + summary */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-800">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tools, categories, or keys..."
            aria-label="Search tools"
            className="w-full h-9 rounded-md bg-[#0a101d] border border-slate-700/80 pl-8.5 pr-3 text-[13px] text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none transition-colors"
          />
        </div>
        <p className="text-xs text-slate-300 tabular-nums">
          {filteredTools.length} of {tools.length} tools
        </p>
      </div>

      {filteredTools.length === 0 ? (
        <div className="rounded-lg border border-slate-700/80 bg-[#0a101d] px-6 py-12 text-center">
          <Wrench className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <h3 className="mt-3 text-sm font-semibold text-white">
            {tools.length === 0 ? 'No tools registered yet' : 'No matching tools found'}
          </h3>
          <p className="mt-1 text-xs text-slate-300 max-w-md mx-auto">
            {tools.length === 0
              ? 'Add shared team tools like Redis, RabbitMQ, or Grafana along with custom key-value properties.'
              : 'Try searching with a different keyword.'}
          </p>
          {tools.length === 0 && (
            <button
              type="button"
              onClick={openFreshModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
            >
              <Plus className="h-4 w-4" />
              <span>Add First Tool</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredTools.map((tool, toolIdx) => {
            const canMoveUp = toolIdx > 0;
            const canMoveDown = toolIdx < filteredTools.length - 1;
            const isDropTarget =
              dragToolId !== null &&
              dragToolId !== tool.id &&
              dragOverToolId === tool.id;

            return (
            <article
              key={tool.id}
              data-testid={`tool-card-${tool.id}`}
              aria-label={`Tool ${tool.name}`}
              onDragOver={(e) => {
                if (!dragToolId || dragToolId === tool.id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverToolId !== tool.id) {
                  setDragOverToolId(tool.id);
                }
              }}
              onDragLeave={() => {
                if (dragOverToolId === tool.id) {
                  setDragOverToolId(null);
                }
              }}
              onDrop={(e) => {
                if (!dragToolId) return;
                e.preventDefault();
                handleDropTool(tool.id);
              }}
              className={`rounded-lg border bg-[#0a101d] flex flex-col overflow-hidden transition-colors ${
                isDropTarget
                  ? 'border-sky-400 ring-2 ring-sky-400/50 bg-sky-500/[0.06]'
                  : 'border-slate-700/80'
              } ${dragToolId === tool.id ? 'opacity-55' : ''}`}
            >
              {/* Compact Header */}
              <div className="flex items-start justify-between gap-2 px-3 py-2.5 border-b border-slate-800">
                <div className="flex items-start gap-1.5 min-w-0">
                  {filteredTools.length > 1 && (
                    <HoverTooltip label="Drag to reorder tool" accent="slate">
                      <span
                        draggable
                        onDragStart={(e) => {
                          setDragToolId(tool.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', tool.id);
                        }}
                        onDragEnd={() => {
                          setDragToolId(null);
                          setDragOverToolId(null);
                        }}
                        aria-label={`Drag to reorder tool ${tool.name}`}
                        className="mt-0.5 inline-flex h-6 w-4 shrink-0 items-center justify-center rounded text-slate-500 hover:text-slate-200 hover:bg-slate-800 cursor-grab active:cursor-grabbing transition-colors"
                      >
                        <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </HoverTooltip>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                      <h2 className="text-sm font-semibold text-white">
                        {tool.name}
                      </h2>
                      {tool.category && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-xs text-slate-400">
                            {tool.category}
                          </span>
                        </>
                      )}
                      {tool.url && isSafeDisplayUrl(tool.url) && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <HoverTooltip
                            label="Tool URL"
                            value={tool.url}
                            hint="Click to open"
                            accent="sky"
                          >
                            <a
                              href={tool.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-0.5 text-xs text-sky-400 hover:text-sky-300"
                            >
                              <span>Open</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          </HoverTooltip>
                        </>
                      )}
                    </div>
                    {tool.description && (
                      <p
                        title={tool.description}
                        className="mt-0.5 text-xs text-slate-400 truncate"
                      >
                        {tool.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  {filteredTools.length > 1 && (
                    <>
                      <HoverTooltip
                        label="Move tool earlier"
                        accent="slate"
                        disabled={!canMoveUp}
                      >
                        <button
                          type="button"
                          disabled={!canMoveUp}
                          onClick={() => handleMoveTool(tool.id, 'up')}
                          aria-label={`Move tool ${tool.name} earlier`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 disabled:text-slate-700 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                      </HoverTooltip>
                      <HoverTooltip
                        label="Move tool later"
                        accent="slate"
                        disabled={!canMoveDown}
                      >
                        <button
                          type="button"
                          disabled={!canMoveDown}
                          onClick={() => handleMoveTool(tool.id, 'down')}
                          aria-label={`Move tool ${tool.name} later`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-sky-300 disabled:text-slate-700 disabled:hover:bg-transparent disabled:cursor-not-allowed transition-colors"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </HoverTooltip>
                    </>
                  )}
                  <HoverTooltip label="Edit tool" accent="slate">
                    <button
                      type="button"
                      onClick={() => openEditModal(tool)}
                      aria-label={`Edit tool ${tool.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </HoverTooltip>
                  <HoverTooltip label="Delete tool" accent="rose">
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(tool)}
                      aria-label={`Delete tool ${tool.name}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-300 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </HoverTooltip>
                </div>
              </div>

              {/* Compact Key-Value entries */}
              {tool.entries.length === 0 ? (
                <div className="px-3.5 py-4 text-xs text-slate-400">
                  No key-value fields registered yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/55">
                  {tool.entries.map((entry) => {
                    const isRevealed = Boolean(revealedIds[entry.id]);
                    const displayValue =
                      entry.isSecret && !isRevealed ? '••••••••••' : entry.value;

                    return (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-1.5 hover:bg-slate-800/20 transition-colors"
                      >
                        <div className="flex items-center gap-1 min-w-[90px] shrink-0">
                          {entry.isSecret && (
                            <Lock
                              className="h-2.5 w-2.5 text-amber-400/80 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span className="font-mono text-xs text-slate-400">
                            {entry.key}
                          </span>
                        </div>

                        <div className="flex items-center justify-end gap-1 min-w-0 flex-1">
                          <span
                            className={`font-mono text-xs truncate ${
                              entry.isSecret && !isRevealed
                                ? 'text-slate-500 tracking-widest'
                                : 'text-slate-100'
                            }`}
                          >
                            {displayValue || '—'}
                          </span>

                          {entry.isSecret && entry.value && (
                            <button
                              type="button"
                              onClick={() => toggleReveal(entry.id)}
                              aria-label={
                                isRevealed
                                  ? `Hide ${entry.key} in ${tool.name}`
                                  : `Reveal ${entry.key} in ${tool.name}`
                              }
                              className="shrink-0 p-1 rounded text-slate-400 hover:text-slate-100 transition-colors"
                            >
                              {isRevealed ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}

                          {entry.value && (
                            <button
                              type="button"
                              onClick={() => handleCopy(entry.value, entry.id)}
                              aria-label={`Copy ${entry.key} in ${tool.name}`}
                              className="shrink-0 p-1 rounded text-slate-400 hover:text-sky-300 transition-colors"
                            >
                              {copiedId === entry.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Tool Modal */}
      <ModalShell
        open={isModalOpen}
        title={editingTool ? `Edit Tool: ${editingTool.name}` : 'New Tool'}
        subtitle="Add a tool name and any number of custom key-value pairs."
        onClose={closeModal}
      >
        <ToolForm
          key={editingTool?.id ?? 'new-tool'}
          editingTool={editingTool}
          onCancel={closeModal}
          onSave={(tool) => {
            onSaveTool(tool);
            closeModal();
          }}
        />
      </ModalShell>

      {/* Delete confirmation */}
      <ModalShell
        open={deleteTarget !== null}
        title="Confirm Tool Deletion"
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-5">
            <p className="text-sm text-slate-300">
              Are you sure you want to delete tool &ldquo;{deleteTarget.name}&rdquo; and all of its key-value entries?
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteTool(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-500 text-xs font-semibold text-white hover:bg-rose-400 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

function ToolForm({
  editingTool,
  onCancel,
  onSave,
}: {
  editingTool: TeamTool | null;
  onCancel: () => void;
  onSave: (tool: TeamTool) => void;
}) {
  const [name, setName] = useState(editingTool?.name ?? '');
  const [category, setCategory] = useState(editingTool?.category ?? '');
  const [url, setUrl] = useState(editingTool?.url ?? '');
  const [description, setDescription] = useState(editingTool?.description ?? '');
  const [entries, setEntries] = useState<ToolKeyValue[]>(() =>
    editingTool
      ? editingTool.entries.length > 0
        ? editingTool.entries.map((e) => ({ ...e }))
        : [{ id: generateId('kv'), key: '', value: '', isSecret: false }]
      : [
          { id: generateId('kv'), key: 'Username', value: '', isSecret: false },
          { id: generateId('kv'), key: 'Password', value: '', isSecret: true },
        ]
  );
  const [formError, setFormError] = useState('');

  const updateEntry = (idx: number, patch: Partial<ToolKeyValue>) => {
    setEntries((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const addEntryRow = () => {
    setEntries((prev) => [
      ...prev,
      { id: generateId('kv'), key: '', value: '', isSecret: false },
    ]);
  };

  const removeEntryRow = (idx: number) => {
    setEntries((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Tool name is required.');
      return;
    }
    const validEntries = entries
      .filter((item) => item.key.trim() || item.value.trim())
      .map((item) => ({
        id: item.id,
        key: item.key.trim() || 'Value',
        value: item.value.trim(),
        isSecret: Boolean(item.isSecret),
      }));

    onSave({
      id: editingTool?.id || generateId('tool'),
      name: name.trim(),
      category: category.trim(),
      url: url.trim(),
      description: description.trim(),
      entries: validEntries,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {formError && (
        <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
          {formError}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="tool-name"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Tool Name *
          </label>
          <input
            id="tool-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Redis"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="tool-category"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Category (Optional)
          </label>
          <input
            id="tool-category"
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Cache, Database, Queue, Monitoring..."
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="tool-url"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Access URL (Optional)
          </label>
          <input
            id="tool-url"
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://grafana.company.local"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="tool-desc"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Short Description
          </label>
          <input
            id="tool-desc"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="How the team uses this tool"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="pt-2 border-t border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-200">
            Key / Value Entries
          </p>
          <button
            type="button"
            onClick={addEntryRow}
            className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Row</span>
          </button>
        </div>

        <div className="space-y-2.5">
          {entries.map((entry, idx) => (
            <div
              key={entry.id}
              className="grid grid-cols-12 gap-2 items-center"
            >
              <input
                type="text"
                value={entry.key}
                onChange={(e) => updateEntry(idx, { key: e.target.value })}
                placeholder="Key (e.g. Host)"
                aria-label={`Row ${idx + 1} key`}
                className="col-span-4 h-9 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
              />
              <input
                type="text"
                value={entry.value}
                onChange={(e) => updateEntry(idx, { value: e.target.value })}
                placeholder="Value"
                aria-label={`Row ${idx + 1} value`}
                className="col-span-5 h-9 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
              />
              <label className="col-span-2 flex items-center justify-center gap-1.5 text-[11px] text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(entry.isSecret)}
                  onChange={(e) =>
                    updateEntry(idx, { isSecret: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-amber-400"
                />
                <span>Secret</span>
              </label>
              <button
                type="button"
                onClick={() => removeEntryRow(idx)}
                aria-label={`Delete row ${idx + 1}`}
                className="col-span-1 inline-flex h-9 items-center justify-center rounded-md text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-800/80">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="px-5 py-2 rounded-lg bg-sky-500 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
        >
          {editingTool ? 'Save Changes' : 'Add Tool'}
        </button>
      </div>
    </form>
  );
}
