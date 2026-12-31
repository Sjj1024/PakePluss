'use client'

import { create } from 'zustand'
import {
    DEFAULT_FEATURE_ENABLED,
    DEFAULT_PACK_ENABLED,
    type FeatureEnabledConfig,
    type PackEnabledConfig,
} from '@/lib/update-manifest'

type RemoteConfigState = {
    /** Pack platform switches from updater `rawJson.packEnabled`. */
    packEnabled: PackEnabledConfig
    /** Feature switches from updater `rawJson.featureEnabled`. */
    featureEnabled: FeatureEnabledConfig
    setPackEnabled: (packEnabled: PackEnabledConfig) => void
    setFeatureEnabled: (featureEnabled: FeatureEnabledConfig) => void
}

export const selectPackEnabled = (s: RemoteConfigState) => s.packEnabled
export const selectFeatureEnabled = (s: RemoteConfigState) => s.featureEnabled

export const useRemoteConfigStore = create<RemoteConfigState>((set) => ({
    packEnabled: { ...DEFAULT_PACK_ENABLED },
    featureEnabled: { ...DEFAULT_FEATURE_ENABLED },
    setPackEnabled: (packEnabled) => set({ packEnabled }),
    setFeatureEnabled: (featureEnabled) => set({ featureEnabled }),
}))
