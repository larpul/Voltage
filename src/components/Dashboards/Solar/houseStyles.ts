/**
 * Three architectural home styles for the 3D view, one per customer type.
 * Each style drives the house geometry's colors, footprint size, roof pitch
 * and features so different customer types read as visibly different homes.
 */
export type CustomerType = 'Premium' | 'Residential' | 'Ranch'
export type HomeStyle = 'modern' | 'classic' | 'ranch'

export interface HomeStyleConfig {
  style: HomeStyle
  label: string
  wallColor: string
  roofColor: string
  roofEdgeColor: string
  trimColor: string
  doorColor: string
  chimneyColor: string
  foundationColor: string | null
  widthScale: number
  depthScale: number
  wallHeight: number
  pitch: number
  terrace: boolean
  balcony: boolean
  porch: boolean
}

export const CUSTOMER_TYPE_LABEL: Record<CustomerType, string> = {
  Premium: 'Premium',
  Residential: 'Residential',
  Ranch: 'Ranch',
}

export const HOME_STYLES: Record<HomeStyle, HomeStyleConfig> = {
  // Image 1 — multi-level white home, charcoal gabled roof with a flat terrace
  modern: {
    style: 'modern',
    label: 'Modern',
    wallColor: '#f6f5f2',
    roofColor: '#3b4147',
    roofEdgeColor: '#2a2f34',
    trimColor: '#cdd2d6',
    doorColor: '#2b3037',
    chimneyColor: '#8c8d8e',
    foundationColor: null,
    widthScale: 1.12,
    depthScale: 1.0,
    wallHeight: 3.2,
    pitch: 0.42,
    terrace: true,
    balcony: true,
    porch: false,
  },
  // Image 2 — classic two-story with a steep orange tile roof and wood trim
  classic: {
    style: 'classic',
    label: 'Classic',
    wallColor: '#f4f0e7',
    roofColor: '#e88344',
    roofEdgeColor: '#c46a2e',
    trimColor: '#c47a46',
    doorColor: '#a86334',
    chimneyColor: '#8d8b88',
    foundationColor: '#9a958c',
    widthScale: 1.0,
    depthScale: 1.0,
    wallHeight: 2.9,
    pitch: 0.62,
    terrace: false,
    balcony: true,
    porch: false,
  },
  // Single-story ranch — long, low brown roof with a covered front porch
  ranch: {
    style: 'ranch',
    label: 'Ranch',
    wallColor: '#ece6db',
    roofColor: '#6f5642',
    roofEdgeColor: '#52402f',
    trimColor: '#b39a74',
    doorColor: '#6b4f2e',
    chimneyColor: '#8d8b88',
    foundationColor: null,
    widthScale: 1.35,
    depthScale: 0.92,
    wallHeight: 2.7,
    pitch: 0.28,
    terrace: false,
    balcony: false,
    porch: true,
  },
}

export const CUSTOMER_TYPE_STYLE: Record<CustomerType, HomeStyle> = {
  Premium: 'modern',
  Residential: 'classic',
  Ranch: 'ranch',
}

export const styleForCustomerType = (type: CustomerType): HomeStyle => CUSTOMER_TYPE_STYLE[type] ?? 'classic'
