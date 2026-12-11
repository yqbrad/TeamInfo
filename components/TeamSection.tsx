'use client';

import { useMemo, useState } from 'react';
import {
  Cake,
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  PartyPopper,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wand2,
} from 'lucide-react';
import type { TeamMember } from '@/lib/types';
import {
  AVATAR_PHOTO_EDIT_PROMPT,
  AVATAR_SCRATCH_PROMPT,
  filterMembers,
  formatJalaliDisplay,
  formatPhoneForTelHref,
  generateId,
  isJalaliBirthdayToday,
  isSafeDisplayUrl,
} from '@/lib/team-logic';
import ModalShell from './ModalShell';
import JalaliDatePicker from './JalaliDatePicker';
import { BirthdayBanner, BirthdayConfettiOverlay } from './BirthdayCelebration';

interface TeamSectionProps {
  members: TeamMember[];
  onSaveMember: (member: TeamMember) => void;
  onDeleteMember: (memberId: string) => void;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
  onOpenCreateModal: () => void;
  onNotify: (msg: string) => void;
}

const SAMPLE_AVATAR_PREVIEWS = [
  { src: '/images/avatar-ali.jpg', alt: 'Sample studio portrait 1' },
  { src: '/images/avatar-sara.jpg', alt: 'Sample studio portrait 2' },
  { src: '/images/avatar-reza.jpg', alt: 'Sample studio portrait 3' },
  { src: '/images/avatar-niloufar.jpg', alt: 'Sample studio portrait 4' },
];

function resizeImageToDataUrl(file: File, maxSize = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_failed'));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error('decode_failed'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function MemberAvatar({
  member,
  isBirthday,
}: {
  member: TeamMember;
  isBirthday: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials =
    `${member.firstName.charAt(0) || ''}${member.lastName.charAt(0) || ''}`.trim().toUpperCase() || '?';

  const ringClass = isBirthday
    ? 'ring-2 ring-amber-400/85 ring-offset-2 ring-offset-[#060913] border-amber-400/60'
    : 'border-slate-800';

  if (!member.avatarUrl || imgFailed) {
    return (
      <div
        className={`h-12 w-12 rounded-lg bg-slate-900 border flex items-center justify-center text-sm font-semibold text-sky-300 shrink-0 ${ringClass}`}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={member.avatarUrl}
      alt={`Portrait of ${member.firstName} ${member.lastName}`}
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`h-12 w-12 rounded-lg object-cover border shrink-0 bg-slate-950 ${ringClass}`}
    />
  );
}

export default function TeamSection({
  members,
  onSaveMember,
  onDeleteMember,
  createModalOpen,
  onCloseCreateModal,
  onOpenCreateModal,
  onNotify,
}: TeamSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [promptModalOpen, setPromptModalOpen] = useState(false);

  // Modal state
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeamMember | null>(null);

  const filteredMembers = useMemo(
    () => filterMembers(members, searchQuery),
    [members, searchQuery]
  );

  const birthdayIds = useMemo(() => {
    const today = new Date();
    const set = new Set<string>();
    for (const m of members) {
      if (isJalaliBirthdayToday(m.birthDateJalali, today)) {
        set.add(m.id);
      }
    }
    return set;
  }, [members]);

  const isModalOpen = createModalOpen || editingMember !== null;

  const openFreshModal = () => {
    setEditingMember(null);
    onOpenCreateModal();
  };

  const openEditModal = (member: TeamMember) => {
    setEditingMember(member);
  };

  const closeModal = () => {
    setEditingMember(null);
    onCloseCreateModal();
  };

  const handleCopy = async (val: string, key: string, customToast?: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      onNotify(customToast || 'Copied to clipboard');
      window.setTimeout(
        () => setCopiedKey((prev) => (prev === key ? null : prev)),
        1500
      );
    } catch {
      onNotify('Could not copy automatically');
    }
  };

  return (
    <div className="space-y-3">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-800/75">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, role, ID, phone, email..."
            aria-label="Search team members"
            className="w-full h-8 rounded-md bg-[#050811]/95 border border-slate-800/90 pl-8 pr-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400/80 focus:outline-none transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-slate-400 tabular-nums flex items-center gap-1.5">
            <span>{filteredMembers.length} members</span>
            {birthdayIds.size > 0 && (
              <>
                <span className="text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                  <PartyPopper className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {birthdayIds.size}{' '}
                    {birthdayIds.size === 1 ? 'Birthday' : 'Birthdays'} today
                  </span>
                </span>
              </>
            )}
          </p>

          <button
            type="button"
            onClick={() => setPromptModalOpen(true)}
            className="h-8 inline-flex items-center gap-1.5 rounded-md border border-slate-800 bg-[#060913]/90 px-2.5 text-[11px] font-medium text-slate-200 hover:border-sky-500/60 hover:text-sky-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <Wand2 className="h-3 w-3 text-sky-400" aria-hidden="true" />
            <span>Avatar Prompt</span>
          </button>
        </div>
      </div>

      {filteredMembers.length === 0 ? (
        <div className="rounded-lg border border-slate-800/75 bg-[#060913]/85 backdrop-blur-md px-6 py-12 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
          <h3 className="mt-3 text-sm font-semibold text-slate-200">
            {members.length === 0
              ? 'No team members added yet'
              : 'No matching team members found'}
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Add teammates with their role, employee code, mobile, extension, Talk link, emails, photo, and Jalali birth date.
          </p>
          {members.length === 0 && (
            <button
              type="button"
              onClick={openFreshModal}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add First Member</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredMembers.map((member) => {
            const fullName = `${member.firstName} ${member.lastName}`;
            const isBirthday = birthdayIds.has(member.id);
            const mobileTelHref = formatPhoneForTelHref(member.mobile);
            const extTelHref = formatPhoneForTelHref(member.internalExt);
            const hasValidTalkLink =
              Boolean(member.talkLink) && isSafeDisplayUrl(member.talkLink);

            return (
              <article
                key={member.id}
                aria-label={`Profile of ${fullName}`}
                data-birthday={isBirthday ? 'true' : 'false'}
                className={`relative rounded-lg border bg-[#060913]/90 backdrop-blur-md overflow-hidden transition-colors ${
                  isBirthday
                    ? 'border-amber-400/55 shadow-[0_0_24px_-8px_rgba(251,191,36,0.38)]'
                    : 'border-slate-800/80'
                }`}
              >
                {isBirthday && <BirthdayConfettiOverlay />}
                {isBirthday && <BirthdayBanner firstName={member.firstName} />}

                {/* Compact top identity row */}
                <div className="relative z-20 flex items-start justify-between gap-2.5 px-3.5 py-2.5 border-b border-slate-800/75">
                  <div className="flex items-center gap-3 min-w-0">
                    <MemberAvatar member={member} isBirthday={isBirthday} />
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-50 truncate">
                        {fullName}
                      </h2>
                      <p className="text-xs text-sky-300/90 truncate">
                        {member.role}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                        {member.employeeCode && (
                          <span className="tabular-nums">
                            #{member.employeeCode}
                          </span>
                        )}
                        {member.employeeCode && member.birthDateJalali && (
                          <span className="text-slate-600" aria-hidden="true">
                            ·
                          </span>
                        )}
                        {member.birthDateJalali && (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              isBirthday ? 'text-amber-300 font-medium' : ''
                            }`}
                          >
                            <Cake
                              className={`h-3 w-3 ${
                                isBirthday ? 'text-amber-400' : 'text-slate-500'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{formatJalaliDisplay(member.birthDateJalali)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(member)}
                      aria-label={`Edit ${fullName}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-slate-800/80 hover:text-slate-100 transition-colors"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(member)}
                      aria-label={`Remove ${fullName}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:bg-rose-500/15 hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Compact contact details */}
                <div className="relative z-20 divide-y divide-slate-800/55 text-[11px]">
                  <div className="grid grid-cols-2 divide-x divide-slate-800/55">
                    <div className="flex items-center justify-between gap-1.5 px-3.5 py-1.5 min-w-0">
                      <span className="inline-flex items-center gap-1 text-slate-500 shrink-0">
                        <Phone className="h-3 w-3" aria-hidden="true" />
                        Mob
                      </span>
                      <div className="flex items-center gap-1 min-w-0">
                        {mobileTelHref ? (
                          <a
                            href={mobileTelHref}
                            title={`Call ${fullName} (${member.mobile})`}
                            aria-label={`Call mobile ${member.mobile} for ${fullName}`}
                            className="font-mono text-sky-300 hover:text-sky-200 hover:underline tabular-nums truncate transition-colors"
                          >
                            {member.mobile}
                          </a>
                        ) : (
                          <span className="font-mono text-slate-500">—</span>
                        )}
                        {member.mobile && (
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(member.mobile, `${member.id}-mob`)
                            }
                            aria-label={`Copy mobile for ${fullName}`}
                            className="p-0.5 rounded text-slate-500 hover:text-sky-300 shrink-0"
                          >
                            {copiedKey === `${member.id}-mob` ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 px-3.5 py-1.5 min-w-0">
                      <span className="text-slate-500 shrink-0">Ext</span>
                      <div className="flex items-center gap-1">
                        {extTelHref ? (
                          <a
                            href={extTelHref}
                            title={`Dial extension ${member.internalExt}`}
                            aria-label={`Dial extension ${member.internalExt} for ${fullName}`}
                            className="font-mono text-sky-300 hover:text-sky-200 hover:underline tabular-nums transition-colors"
                          >
                            {member.internalExt}
                          </a>
                        ) : (
                          <span className="font-mono text-slate-500">—</span>
                        )}
                        {member.internalExt && (
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(member.internalExt, `${member.id}-ext`)
                            }
                            aria-label={`Copy extension for ${fullName}`}
                            className="p-0.5 rounded text-slate-500 hover:text-sky-300"
                          >
                            {copiedKey === `${member.id}-ext` ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Talk Chat Link Row */}
                  <div className="flex items-center justify-between gap-2 px-3.5 py-1.5">
                    <span className="inline-flex items-center gap-1 text-slate-500 shrink-0">
                      <MessageCircle className="h-3 w-3 text-sky-400/80" aria-hidden="true" />
                      Talk
                    </span>
                    <div className="flex items-center gap-1 min-w-0">
                      {hasValidTalkLink ? (
                        <>
                          <a
                            href={member.talkLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Chat with ${fullName} on Talk`}
                            title={member.talkLink}
                            className="inline-flex items-center gap-1 font-medium text-sky-300 hover:text-sky-200 hover:underline truncate transition-colors"
                          >
                            <span>Open Talk Chat</span>
                            <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(
                                member.talkLink,
                                `${member.id}-talk`,
                                'Talk link copied'
                              )
                            }
                            aria-label={`Copy Talk link for ${fullName}`}
                            className="shrink-0 p-0.5 rounded text-slate-500 hover:text-sky-300"
                          >
                            {copiedKey === `${member.id}-talk` ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </>
                      ) : (
                        <span className="font-mono text-slate-600">—</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3.5 py-1.5">
                    <span className="inline-flex items-center gap-1 text-slate-500 shrink-0">
                      <Mail className="h-3 w-3" aria-hidden="true" />
                      Work
                    </span>
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        title={member.companyEmail}
                        className="font-mono text-slate-200 truncate"
                      >
                        {member.companyEmail || '—'}
                      </span>
                      {member.companyEmail && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(member.companyEmail, `${member.id}-cmail`)
                          }
                          aria-label={`Copy company email for ${fullName}`}
                          className="shrink-0 p-0.5 rounded text-slate-500 hover:text-sky-300"
                        >
                          {copiedKey === `${member.id}-cmail` ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3.5 py-1.5">
                    <span className="text-slate-500 shrink-0">Gmail</span>
                    <div className="flex items-center gap-1 min-w-0">
                      <span
                        title={member.gmail}
                        className="font-mono text-slate-200 truncate"
                      >
                        {member.gmail || '—'}
                      </span>
                      {member.gmail && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(member.gmail, `${member.id}-gmail`)
                          }
                          aria-label={`Copy Gmail for ${fullName}`}
                          className="shrink-0 p-0.5 rounded text-slate-500 hover:text-sky-300"
                        >
                          {copiedKey === `${member.id}-gmail` ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Avatar Style Prompt Modal */}
      <ModalShell
        open={promptModalOpen}
        title="Team Avatar Style Prompt"
        subtitle="Use these prompts with any AI image generator to create a matching midnight-studio team portrait."
        onClose={() => setPromptModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-5">
          {/* Style Reference Strip */}
          <div className="flex items-center gap-3 pb-4 border-b border-slate-800/80">
            <div className="flex items-center gap-2 shrink-0">
              {SAMPLE_AVATAR_PREVIEWS.map((img) => (
                <img
                  key={img.src}
                  src={img.src}
                  alt={img.alt}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-lg object-cover border border-slate-700/80 bg-slate-950"
                />
              ))}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Deep charcoal-navy painterly studio backdrop, soft warm rim light,
              minimalist dark knitwear, and 85mm shallow depth of field (1:1 square).
            </p>
          </div>

          {/* Prompt 1: Transform Existing Photo */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-100">
                  1. Transform Your Own Photo (Recommended)
                </h3>
                <p className="text-[11px] text-slate-400">
                  Upload a clear selfie to Gemini, ChatGPT, or an AI image editor and paste this prompt.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    AVATAR_PHOTO_EDIT_PROMPT,
                    'avatar-prompt-edit',
                    'Photo transform prompt copied'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedKey === 'avatar-prompt-edit' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Prompt</span>
                  </>
                )}
              </button>
            </div>
            <pre className="rounded-lg border border-slate-800 bg-[#03050c] p-3 text-[11px] leading-relaxed text-slate-200 whitespace-pre-wrap font-mono select-all">
              {AVATAR_PHOTO_EDIT_PROMPT}
            </pre>
          </div>

          {/* Prompt 2: From Scratch */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-100">
                  2. Generate From Description
                </h3>
                <p className="text-[11px] text-slate-400">
                  Replace the bracketed placeholder with your own description.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    AVATAR_SCRATCH_PROMPT,
                    'avatar-prompt-scratch',
                    'Text-to-image prompt copied'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#070b15] px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:border-sky-500/60 hover:text-sky-200 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedKey === 'avatar-prompt-scratch' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Prompt</span>
                  </>
                )}
              </button>
            </div>
            <pre className="rounded-lg border border-slate-800 bg-[#03050c] p-3 text-[11px] leading-relaxed text-slate-300 whitespace-pre-wrap font-mono select-all">
              {AVATAR_SCRATCH_PROMPT}
            </pre>
          </div>
        </div>
      </ModalShell>

      {/* Create / Edit Member Modal */}
      <ModalShell
        open={isModalOpen}
        title={
          editingMember
            ? `Edit Member: ${editingMember.firstName} ${editingMember.lastName}`
            : 'Add Team Member'
        }
        subtitle="Member profiles are openly editable by anyone on the team."
        onClose={closeModal}
      >
        <MemberForm
          key={editingMember?.id ?? 'new-member'}
          editingMember={editingMember}
          onCancel={closeModal}
          onCopyPrompt={() =>
            handleCopy(
              AVATAR_PHOTO_EDIT_PROMPT,
              'modal-avatar-prompt',
              'Avatar style prompt copied'
            )
          }
          promptCopied={copiedKey === 'modal-avatar-prompt'}
          onSave={(member) => {
            onSaveMember(member);
            closeModal();
          }}
        />
      </ModalShell>

      {/* Delete confirmation */}
      <ModalShell
        open={deleteTarget !== null}
        title="Confirm Member Removal"
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-5">
            <p className="text-sm text-slate-300">
              Are you sure you want to remove &ldquo;{deleteTarget.firstName} {deleteTarget.lastName}&rdquo; from the team directory?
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
                  onDeleteMember(deleteTarget.id);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-500 text-xs font-semibold text-white hover:bg-rose-400 transition-colors"
              >
                Remove
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}

function MemberForm({
  editingMember,
  onCancel,
  onCopyPrompt,
  promptCopied,
  onSave,
}: {
  editingMember: TeamMember | null;
  onCancel: () => void;
  onCopyPrompt: () => void;
  promptCopied: boolean;
  onSave: (member: TeamMember) => void;
}) {
  const [firstName, setFirstName] = useState(editingMember?.firstName ?? '');
  const [lastName, setLastName] = useState(editingMember?.lastName ?? '');
  const [role, setRole] = useState(editingMember?.role ?? '');
  const [employeeCode, setEmployeeCode] = useState(
    editingMember?.employeeCode ?? ''
  );
  const [mobile, setMobile] = useState(editingMember?.mobile ?? '');
  const [internalExt, setInternalExt] = useState(
    editingMember?.internalExt ?? ''
  );
  const [companyEmail, setCompanyEmail] = useState(
    editingMember?.companyEmail ?? ''
  );
  const [gmail, setGmail] = useState(editingMember?.gmail ?? '');
  const [talkLink, setTalkLink] = useState(editingMember?.talkLink ?? '');
  const [birthDateJalali, setBirthDateJalali] = useState(
    editingMember?.birthDateJalali ?? '1375/01/01'
  );
  const [avatarUrl, setAvatarUrl] = useState(editingMember?.avatarUrl ?? '');
  const [showInlinePrompt, setShowInlinePrompt] = useState(false);
  const [formError, setFormError] = useState('');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Only image files are allowed.');
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file, 256);
      setAvatarUrl(dataUrl);
      setFormError('');
    } catch {
      setFormError('Failed to process uploaded image.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      setFormError('First name and last name are required.');
      return;
    }
    if (!role.trim()) {
      setFormError('Role is required.');
      return;
    }
    if (talkLink.trim() && !isSafeDisplayUrl(talkLink.trim())) {
      setFormError('Talk link must start with https:// or http://');
      return;
    }

    onSave({
      id: editingMember?.id || generateId('mem'),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      role: role.trim(),
      employeeCode: employeeCode.trim(),
      mobile: mobile.trim(),
      internalExt: internalExt.trim(),
      companyEmail: companyEmail.trim(),
      gmail: gmail.trim(),
      talkLink: talkLink.trim(),
      birthDateJalali: birthDateJalali.trim(),
      avatarUrl: avatarUrl.trim(),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {formError && (
        <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
          {formError}
        </p>
      )}

      <div className="space-y-3 pb-3 border-b border-slate-800/80">
        <div className="flex flex-wrap items-center gap-4">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt="Profile preview"
              referrerPolicy="no-referrer"
              className="h-16 w-16 rounded-xl object-cover border border-slate-700"
            />
          ) : (
            <div className="h-16 w-16 rounded-xl bg-[#03050c] border border-slate-800 flex items-center justify-center text-xs text-slate-500">
              No Photo
            </div>
          )}

          <div className="flex-1 min-w-[200px] space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#03050c] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-sky-400 cursor-pointer transition-colors">
                <Upload className="h-3.5 w-3.5" />
                <span>Upload Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() => setShowInlinePrompt((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#03050c] px-2.5 py-1.5 text-xs font-medium text-sky-300 hover:border-sky-500/60 transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{showInlinePrompt ? 'Hide Style Prompt' : 'Avatar AI Prompt'}</span>
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => setAvatarUrl('')}
                  className="text-xs text-rose-400 hover:text-rose-300 px-2 py-1"
                >
                  Remove
                </button>
              )}
            </div>
            <input
              type="text"
              value={avatarUrl.startsWith('data:') ? '' : avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="Or paste a direct image URL (https://...)"
              aria-label="Profile image URL"
              className="w-full h-9 rounded-md bg-[#03050c] border border-slate-800/90 px-2.5 font-mono text-xs text-slate-200 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
            />
          </div>
        </div>

        {showInlinePrompt && (
          <div className="rounded-lg border border-slate-800 bg-[#03050c] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-slate-300">
                Upload your photo to an AI image tool with this prompt to match the team style:
              </span>
              <button
                type="button"
                onClick={onCopyPrompt}
                className="inline-flex items-center gap-1 rounded bg-sky-500/15 border border-sky-500/40 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/25 shrink-0"
              >
                {promptCopied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <p className="font-mono text-[11px] text-slate-400 leading-relaxed select-all">
              {AVATAR_PHOTO_EDIT_PROMPT}
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="mem-first-name"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            First Name *
          </label>
          <input
            id="mem-first-name"
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="e.g. Ali"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="mem-last-name"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Last Name *
          </label>
          <input
            id="mem-last-name"
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="e.g. Rezaei"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="mem-role"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Role / Title *
          </label>
          <input
            id="mem-role"
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="Backend Engineer, Product Designer..."
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="mem-code"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Employee ID
          </label>
          <input
            id="mem-code"
            type="text"
            value={employeeCode}
            onChange={(e) => setEmployeeCode(e.target.value)}
            placeholder="1042"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="mem-mobile"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Mobile Number
          </label>
          <input
            id="mem-mobile"
            type="tel"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="09123456789"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="mem-ext"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Internal Extension
          </label>
          <input
            id="mem-ext"
            type="text"
            value={internalExt}
            onChange={(e) => setInternalExt(e.target.value)}
            placeholder="204"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-sm text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="mem-talk-link"
          className="block text-xs font-medium text-slate-300 mb-1.5"
        >
          Talk Chat Link
        </label>
        <input
          id="mem-talk-link"
          type="url"
          value={talkLink}
          onChange={(e) => setTalkLink(e.target.value)}
          placeholder="https://talk.pod.ir/?uid=..."
          className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="mem-company-email"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Company Email
          </label>
          <input
            id="mem-company-email"
            type="email"
            value={companyEmail}
            onChange={(e) => setCompanyEmail(e.target.value)}
            placeholder="name@company.com"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="mem-gmail"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Gmail
          </label>
          <input
            id="mem-gmail"
            type="email"
            value={gmail}
            onChange={(e) => setGmail(e.target.value)}
            placeholder="name@gmail.com"
            className="w-full h-10 rounded-lg bg-[#03050c] border border-slate-800/90 px-3 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <p className="text-xs font-medium text-slate-300 mb-1.5">
          Birth Date (Jalali / Shamsi)
        </p>
        <JalaliDatePicker
          value={birthDateJalali}
          onChange={setBirthDateJalali}
          idPrefix="member-birth"
        />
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
          {editingMember ? 'Save Changes' : 'Add Member'}
        </button>
      </div>
    </form>
  );
}
