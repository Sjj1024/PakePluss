'use client'

import {
    formCheckboxClass,
    formInputClass,
    formInputInnerClass,
    formInputShellClass,
    formInputSuffixButtonClass,
    formLabelClass,
} from '@/components/app-detail/form-field-styles'
import { FormSingleSelect } from '@/components/app-detail/form-single-select'
import {
    dateInputToIso,
    isoToDateInput,
    normalizeWebclipDurationUntilRemoval,
    normalizeWebclipPayloadScope,
    WEBCLIP_PAYLOAD_SCOPES,
    type WebclipConfig,
    type WebclipPayloadScope,
} from '@/lib/app-config'

export type WebclipConfigLabels = {
    title: string
    fullscreen: string
    allowDelete: string
    orgName: string
    orgNamePlaceholder: string
    desc: string
    descPlaceholder: string
    expirationDate: string
    expirationDateHint: string
    durationUntilRemoval: string
    durationUntilRemovalPlaceholder: string
    durationUntilRemovalHint: string
    consentText: string
    consentTextPlaceholder: string
    payloadScope: string
    payloadScopeUnset: string
    payloadScopeUser: string
    payloadScopeSystem: string
    removalDate: string
    removalDateHint: string
    clearDate: string
}

type WebclipConfigSectionProps = {
    labels: WebclipConfigLabels
    webclip: WebclipConfig
    onWebclipChange: (patch: Partial<WebclipConfig>) => void
}

const cardClass =
    'rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-700 dark:bg-zinc-900'

const cardTitleClass =
    'text-base font-semibold tracking-tight text-zinc-900 dark:text-white'

const hintClass = 'text-xs text-zinc-500 dark:text-zinc-400'

function CheckRow({
    id,
    label,
    checked,
    onChange,
}: {
    id: string
    label: string
    checked: boolean
    onChange: (next: boolean) => void
}) {
    return (
        <label
            htmlFor={id}
            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
        >
            <input
                id={id}
                type="checkbox"
                className={formCheckboxClass}
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
            />
            <span className="min-w-0 text-sm text-zinc-800 dark:text-zinc-200">
                {label}
            </span>
        </label>
    )
}

function OptionalDateField({
    id,
    iso,
    placeholder,
    clearLabel,
    onChange,
}: {
    id: string
    iso: string
    placeholder: string
    clearLabel: string
    onChange: (nextIso: string) => void
}) {
    const localValue = isoToDateInput(iso)

    return (
        <div className={`optional-date-field relative ${formInputShellClass}`}>
            <input
                id={id}
                type="date"
                value={localValue}
                className={`${formInputInnerClass} ${
                    localValue ? '' : 'optional-date-empty'
                }`}
                onChange={(e) => onChange(dateInputToIso(e.target.value))}
            />
            {localValue ? (
                <button
                    type="button"
                    className={formInputSuffixButtonClass()}
                    aria-label={clearLabel}
                    title={clearLabel}
                    onClick={() => onChange('')}
                >
                    <svg
                        className="h-5 w-5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                    >
                        <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                </button>
            ) : (
                <span className="optional-date-placeholder pointer-events-none absolute inset-y-0 left-4 flex items-center text-base text-zinc-400 dark:text-zinc-500">
                    {placeholder}
                </span>
            )}
        </div>
    )
}

function payloadScopeLabel(
    labels: WebclipConfigLabels,
    scope: WebclipPayloadScope,
): string {
    if (scope === 'User') return labels.payloadScopeUser
    if (scope === 'System') return labels.payloadScopeSystem
    return labels.payloadScopeUnset
}

/** iOS unsigned WebClip profile options, shown as its own config page. */
export function WebclipConfigSection({
    labels,
    webclip,
    onWebclipChange,
}: WebclipConfigSectionProps) {
    const payloadScope = normalizeWebclipPayloadScope(webclip.webClipPayloadScope)
    const durationValue =
        webclip.webClipDurationUntilRemoval > 0
            ? String(webclip.webClipDurationUntilRemoval)
            : ''

    return (
        <section className={cardClass} aria-labelledby="webclip-config-title">
            <h3 id="webclip-config-title" className={cardTitleClass}>
                {labels.title}
            </h3>
            <div className="mt-4 flex flex-col gap-5">
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    <CheckRow
                        id="webclip-fullscreen"
                        label={labels.fullscreen}
                        checked={webclip.webClipFullScreen}
                        onChange={(next) =>
                            onWebclipChange({ webClipFullScreen: next })
                        }
                    />
                    <CheckRow
                        id="webclip-allow-delete"
                        label={labels.allowDelete}
                        checked={webclip.webClipRemovable}
                        onChange={(next) =>
                            onWebclipChange({ webClipRemovable: next })
                        }
                    />
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="webclip-org-name"
                            className={formLabelClass}
                        >
                            {labels.orgName}
                        </label>
                        <input
                            id="webclip-org-name"
                            type="text"
                            value={webclip.webClipOrganization}
                            onChange={(e) =>
                                onWebclipChange({
                                    webClipOrganization: e.target.value,
                                })
                            }
                            className={formInputClass}
                            placeholder={labels.orgNamePlaceholder}
                            autoComplete="off"
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label htmlFor="webclip-desc" className={formLabelClass}>
                            {labels.desc}
                        </label>
                        <input
                            id="webclip-desc"
                            type="text"
                            value={webclip.webClipDescription}
                            onChange={(e) =>
                                onWebclipChange({
                                    webClipDescription: e.target.value,
                                })
                            }
                            className={formInputClass}
                            placeholder={labels.descPlaceholder}
                            autoComplete="off"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="webclip-expiration"
                            className={formLabelClass}
                        >
                            {labels.expirationDate}
                        </label>
                        <OptionalDateField
                            id="webclip-expiration"
                            iso={webclip.webClipExpirationDate}
                            placeholder={labels.expirationDateHint}
                            clearLabel={labels.clearDate}
                            onChange={(nextIso) =>
                                onWebclipChange({
                                    webClipExpirationDate: nextIso,
                                })
                            }
                        />
                        <p className={hintClass}>{labels.expirationDateHint}</p>
                    </div>
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="webclip-removal-date"
                            className={formLabelClass}
                        >
                            {labels.removalDate}
                        </label>
                        <OptionalDateField
                            id="webclip-removal-date"
                            iso={webclip.webClipRemovalDate}
                            placeholder={labels.removalDateHint}
                            clearLabel={labels.clearDate}
                            onChange={(nextIso) =>
                                onWebclipChange({
                                    webClipRemovalDate: nextIso,
                                })
                            }
                        />
                        <p className={hintClass}>{labels.removalDateHint}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="webclip-duration"
                            className={formLabelClass}
                        >
                            {labels.durationUntilRemoval}
                        </label>
                        <input
                            id="webclip-duration"
                            type="number"
                            min={0}
                            step={1}
                            value={durationValue}
                            onChange={(e) =>
                                onWebclipChange({
                                    webClipDurationUntilRemoval:
                                        normalizeWebclipDurationUntilRemoval(
                                            e.target.value,
                                        ),
                                })
                            }
                            className={formInputClass}
                            placeholder={labels.durationUntilRemovalPlaceholder}
                            autoComplete="off"
                        />
                        <p className={hintClass}>
                            {labels.durationUntilRemovalHint}
                        </p>
                    </div>
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="webclip-payload-scope"
                            className={formLabelClass}
                        >
                            {labels.payloadScope}
                        </label>
                        <FormSingleSelect
                            aria-label={labels.payloadScope}
                            value={payloadScope}
                            options={WEBCLIP_PAYLOAD_SCOPES.map((scope) => ({
                                value: scope,
                                label: payloadScopeLabel(labels, scope),
                            }))}
                            onChange={(value) =>
                                onWebclipChange({
                                    webClipPayloadScope:
                                        normalizeWebclipPayloadScope(value),
                                })
                            }
                        />
                    </div>
                </div>

                <div className="flex flex-col gap-2">
                    <label htmlFor="webclip-consent" className={formLabelClass}>
                        {labels.consentText}
                    </label>
                    <textarea
                        id="webclip-consent"
                        value={webclip.webClipConsentText}
                        onChange={(e) =>
                            onWebclipChange({
                                webClipConsentText: e.target.value,
                            })
                        }
                        className={`${formInputClass} h-auto min-h-24 py-3`}
                        placeholder={labels.consentTextPlaceholder}
                    />
                </div>
            </div>
        </section>
    )
}
