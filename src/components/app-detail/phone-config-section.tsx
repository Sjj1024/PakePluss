'use client'

import { useState } from 'react'
import {
    formCheckboxClass,
    formInputClass,
    formLabelClass,
} from '@/components/app-detail/form-field-styles'
import { FormSingleSelect } from '@/components/app-detail/form-single-select'

export const PHONE_PERMISSION_KEYS = [
    'networkAccess',
    'downloadFiles',
    'debugDev',
    'location',
    'photosFiles',
    'disableCache',
    'cameraVideo',
    'backgroundPlay',
    'videoFullscreen',
    'preventScreenshot',
    'bluetooth',
    'openExternalApp',
    'notifications',
    'vibration',
    'clipboard',
    'phoneCall',
    'microphone',
    'keepScreenOn',
    'bootAutoStart',
    'swipeBack',
] as const

export type PhonePermissionKey = (typeof PHONE_PERMISSION_KEYS)[number]

/** Same keys as Android shell `safeArea`; labels map 保留顶部 → hide_bottom. */
export const PHONE_SAFE_AREA_KEYS = [
    'all',
    'hide_bottom',
    'hide_top',
    'transparent',
    'hide_all',
] as const

export type PhoneSafeAreaKey = (typeof PHONE_SAFE_AREA_KEYS)[number]

export const PHONE_ORIENTATION_KEYS = ['all', 'portrait', 'landscape'] as const

export type PhoneOrientationKey = (typeof PHONE_ORIENTATION_KEYS)[number]

export type PhoneConfigLabels = {
    safeAreaLabel: string
    orientationLabel: string
    safeAreaOptions: Record<PhoneSafeAreaKey, string>
    orientationOptions: Record<PhoneOrientationKey, string>
    permissionsTitle: string
    webClipTitle: string
    permissions: Record<PhonePermissionKey, string>
    webClipFullscreen: string
    webClipAllowDelete: string
    webClipOrgName: string
    webClipOrgNamePlaceholder: string
    webClipDesc: string
    webClipDescPlaceholder: string
}

type PhoneConfigSectionProps = {
    labels: PhoneConfigLabels
    safeArea: string
    orientation: string
    onSafeAreaChange: (value: PhoneSafeAreaKey) => void
    onOrientationChange: (value: PhoneOrientationKey) => void
    /** Permission / WebClip controls stay local-only until those features ship. */
    disabled?: boolean
    disabledTitle?: string
}

const cardClass =
    'rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-700 dark:bg-zinc-900'

const cardTitleClass =
    'text-base font-semibold tracking-tight text-zinc-900 dark:text-white'

export function normalizePhoneSafeArea(raw: string): PhoneSafeAreaKey {
    return PHONE_SAFE_AREA_KEYS.includes(raw as PhoneSafeAreaKey)
        ? (raw as PhoneSafeAreaKey)
        : 'all'
}

export function normalizePhoneOrientation(raw: string): PhoneOrientationKey {
    return PHONE_ORIENTATION_KEYS.includes(raw as PhoneOrientationKey)
        ? (raw as PhoneOrientationKey)
        : 'all'
}

function PermissionRow({
    id,
    label,
    checked,
    onChange,
    disabled,
    disabledTitle,
}: {
    id: string
    label: string
    checked: boolean
    onChange: (next: boolean) => void
    disabled?: boolean
    disabledTitle?: string
}) {
    return (
        <label
            htmlFor={id}
            title={disabled ? disabledTitle : undefined}
            className={`flex items-center gap-2.5 rounded-xl px-2 py-2.5 ${
                disabled
                    ? 'cursor-not-allowed opacity-60'
                    : 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
            }`}
        >
            <input
                id={id}
                type="checkbox"
                className={formCheckboxClass}
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
            />
            <span className="min-w-0 text-sm text-zinc-800 dark:text-zinc-200">
                {label}
            </span>
        </label>
    )
}

function createDefaultPermissions(): Record<PhonePermissionKey, boolean> {
    return Object.fromEntries(
        PHONE_PERMISSION_KEYS.map((key) => [key, false]),
    ) as Record<PhonePermissionKey, boolean>
}

/** Phone config UI: display options persist; permission checkboxes stay local. */
export function PhoneConfigSection({
    labels,
    safeArea,
    orientation,
    onSafeAreaChange,
    onOrientationChange,
    disabled = false,
    disabledTitle,
}: PhoneConfigSectionProps) {
    const [permissions, setPermissions] = useState(createDefaultPermissions)
    const [webClipFullscreen, setWebClipFullscreen] = useState(false)
    const [webClipAllowDelete, setWebClipAllowDelete] = useState(true)
    const [orgName, setOrgName] = useState('')
    const [webClipDesc, setWebClipDesc] = useState('')
    const safeAreaValue = normalizePhoneSafeArea(safeArea)
    const orientationValue = normalizePhoneOrientation(orientation)

    function setPermission(key: PhonePermissionKey, next: boolean) {
        if (disabled) return
        setPermissions((prev) => ({ ...prev, [key]: next }))
    }

    return (
        <div className="flex w-full flex-col gap-5">
            <section className={cardClass} aria-labelledby="phone-display-title">
                <h3 id="phone-display-title" className="sr-only">
                    {labels.safeAreaLabel} / {labels.orientationLabel}
                </h3>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="phone-safe-area"
                            className={formLabelClass}
                        >
                            {labels.safeAreaLabel}
                        </label>
                        <FormSingleSelect
                            aria-label={labels.safeAreaLabel}
                            value={safeAreaValue}
                            options={PHONE_SAFE_AREA_KEYS.map((key) => ({
                                value: key,
                                label: labels.safeAreaOptions[key],
                            }))}
                            onChange={(value) =>
                                onSafeAreaChange(normalizePhoneSafeArea(value))
                            }
                        />
                    </div>
                    <div className="flex flex-col gap-2">
                        <label
                            htmlFor="phone-orientation"
                            className={formLabelClass}
                        >
                            {labels.orientationLabel}
                        </label>
                        <FormSingleSelect
                            aria-label={labels.orientationLabel}
                            value={orientationValue}
                            options={PHONE_ORIENTATION_KEYS.map((key) => ({
                                value: key,
                                label: labels.orientationOptions[key],
                            }))}
                            onChange={(value) =>
                                onOrientationChange(
                                    normalizePhoneOrientation(value),
                                )
                            }
                        />
                    </div>
                </div>
            </section>

            <section className={cardClass} aria-labelledby="phone-perm-title">
                <h3 id="phone-perm-title" className={cardTitleClass}>
                    {labels.permissionsTitle}
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {PHONE_PERMISSION_KEYS.map((key) => (
                        <PermissionRow
                            key={key}
                            id={`phone-perm-${key}`}
                            label={labels.permissions[key]}
                            checked={permissions[key]}
                            disabled={disabled}
                            disabledTitle={disabledTitle}
                            onChange={(next) => setPermission(key, next)}
                        />
                    ))}
                </div>
            </section>

            <section
                className={cardClass}
                aria-labelledby="phone-webclip-title"
            >
                <h3 id="phone-webclip-title" className={cardTitleClass}>
                    {labels.webClipTitle}
                </h3>
                <div className="mt-4 flex flex-col gap-5">
                    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                        <PermissionRow
                            id="webclip-fullscreen"
                            label={labels.webClipFullscreen}
                            checked={webClipFullscreen}
                            disabled={disabled}
                            disabledTitle={disabledTitle}
                            onChange={setWebClipFullscreen}
                        />
                        <PermissionRow
                            id="webclip-allow-delete"
                            label={labels.webClipAllowDelete}
                            checked={webClipAllowDelete}
                            disabled={disabled}
                            disabledTitle={disabledTitle}
                            onChange={setWebClipAllowDelete}
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                        <div className="flex flex-col gap-2">
                            <label
                                htmlFor="webclip-org-name"
                                className={`${formLabelClass}${disabled ? ' opacity-60' : ''}`}
                            >
                                {labels.webClipOrgName}
                            </label>
                            <input
                                id="webclip-org-name"
                                type="text"
                                value={orgName}
                                onChange={(e) => setOrgName(e.target.value)}
                                className={formInputClass}
                                placeholder={labels.webClipOrgNamePlaceholder}
                                autoComplete="off"
                                disabled={disabled}
                                title={disabled ? disabledTitle : undefined}
                            />
                        </div>
                        <div className="flex flex-col gap-2">
                            <label
                                htmlFor="webclip-desc"
                                className={`${formLabelClass}${disabled ? ' opacity-60' : ''}`}
                            >
                                {labels.webClipDesc}
                            </label>
                            <input
                                id="webclip-desc"
                                type="text"
                                value={webClipDesc}
                                onChange={(e) => setWebClipDesc(e.target.value)}
                                className={formInputClass}
                                placeholder={labels.webClipDescPlaceholder}
                                autoComplete="off"
                                disabled={disabled}
                                title={disabled ? disabledTitle : undefined}
                            />
                        </div>
                    </div>
                </div>
            </section>
        </div>
    )
}
