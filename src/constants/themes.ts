import { AppThemeId, Language } from '../types/cafe';

export interface AppThemePreset {
  id: AppThemeId;
  nameAr: string;
  nameEn: string;
  nameFr: string;
  nameDe: string;
  nameRu: string;
  descAr: string;
  descEn: string;
  // Exact hex values for swatches, inline gradients & QR PNG canvas export
  primaryHex: string;
  primaryDarkHex: string;
  secondaryHex: string;
  accentHex: string;
  accentLightHex: string;
  accentTextHex: string;
  pageBgHex: string;
  surfaceTintHex: string;
  heroOverlay: string;
  // Tailwind utility classes
  appBgClass: string;
  menuPageBgClass: string;
  headerBgClass: string;
  headerBorderClass: string;
  navActiveClass: string;
  pillIdleBgClass: string;
  pillIdleBorderClass: string;
  pillActiveGradientClass: string;
  pillActiveTextClass: string;
  accentTextClass: string;
  primaryTextClass: string;
  surfaceBorderClass: string;
  surfaceSoftBgClass: string;
  primaryBtnGradientClass: string;
  offerBannerGradientClass: string;
  offerBannerBorderClass: string;
  offerBannerTextClass: string;
  menuHeaderGradientClass: string;
  menuHeaderBorderClass: string;
  menuHeaderSubTextClass: string;
  catActiveBarClass: string;
  catIdleBarClass: string;
  catActiveCardClass: string;
  catIdleCardClass: string;
  dockBgClass: string;
  dockBorderClass: string;
  dockTextClass: string;
  dockQrBtnClass: string;
}

export const APP_THEMES: Record<AppThemeId, AppThemePreset> = {
  coastal_gold: {
    id: 'coastal_gold',
    nameAr: 'الأزرق البحري والذهبي (الكلاسيكي)',
    nameEn: 'Coastal Ocean & Gold (Signature)',
    nameFr: 'Océan Côtier & Or (Signature)',
    nameDe: 'Küsten-Ozean & Gold (Klassik)',
    nameRu: 'Океан и Золото (Фирменный)',
    descAr: 'هوية اليخت الساحلية بدرجات الأزرق العميق والذهبي الفاخر',
    descEn: 'Signature yacht ocean navy paired with radiant sunlit gold',
    primaryHex: '#05384C',
    primaryDarkHex: '#042E3F',
    secondaryHex: '#0284C7',
    accentHex: '#D49B2A',
    accentLightHex: '#F7D774',
    accentTextHex: '#05293A',
    pageBgHex: '#E9F7FB',
    surfaceTintHex: '#F4FAFC',
    heroOverlay:
      'linear-gradient(105deg, rgba(4,40,58,0.84) 0%, rgba(7,68,94,0.48) 52%, rgba(5,45,66,0.38) 100%)',
    appBgClass: 'bg-[#E9F7FB] text-[#05384C]',
    menuPageBgClass: 'bg-gradient-to-b from-[#E3F5FC] via-[#F4FAFC] to-[#E6F6FD]',
    headerBgClass: 'bg-[#05384C]',
    headerBorderClass: 'border-[#D49B2A]/60',
    navActiveClass: 'border-[#F7D774] text-[#F7D774]',
    pillIdleBgClass: 'bg-[#084C66]',
    pillIdleBorderClass: 'border-sky-300/35 hover:border-[#F7D774]/70',
    pillActiveGradientClass: 'bg-gradient-to-b from-[#FCE588] to-[#D49B2A]',
    pillActiveTextClass: 'text-[#05384C]',
    accentTextClass: 'text-[#F7D774]',
    primaryTextClass: 'text-[#05384C]',
    surfaceBorderClass: 'border-sky-200',
    surfaceSoftBgClass: 'bg-[#F4FAFC]',
    primaryBtnGradientClass: 'bg-gradient-to-b from-[#074B63] to-[#042E3F]',
    offerBannerGradientClass: 'bg-gradient-to-r from-[#DFAA3A] via-[#F6DC87] to-[#DFAA3A]',
    offerBannerBorderClass: 'border-[#FFF2BE]',
    offerBannerTextClass: 'text-[#05293A]',
    menuHeaderGradientClass: 'bg-gradient-to-b from-[#074B63] to-[#042D3D]',
    menuHeaderBorderClass: 'border-[#E5B84B]',
    menuHeaderSubTextClass: 'text-[#CBEAF7]',
    catActiveBarClass: 'bg-gradient-to-b from-[#F5D27A] to-[#C88E1D] text-[#05293A]',
    catIdleBarClass: 'bg-gradient-to-b from-[#074A63] to-[#042E3F] text-white',
    catActiveCardClass: 'border-[#D49B2A] ring-2 ring-[#F5D27A]/70',
    catIdleCardClass: 'border-sky-200 hover:border-[#0284C7]',
    dockBgClass: 'bg-[#05384C]',
    dockBorderClass: 'border-[#D49B2A]/60',
    dockTextClass: 'text-[#F7D774]',
    dockQrBtnClass: 'bg-gradient-to-b from-[#FCE588] via-[#E8BA4A] to-[#C88E22] text-[#05384C] border-[#FFF2B2]',
  },
  emerald_marina: {
    id: 'emerald_marina',
    nameAr: 'الأخضر اللامع',
    nameEn: 'Green Glow',
    nameFr: 'Vert Éclatant',
    nameDe: 'Leuchtendes Grün',
    nameRu: 'Яркий зелёный',
    descAr: 'أخضر لامع وحيوي بلمسات نعناع فاتحة',
    descEn: 'Vibrant luminous green with fresh mint highlights',
    primaryHex: '#087F3E',
    primaryDarkHex: '#045A2C',
    secondaryHex: '#16C784',
    accentHex: '#A7F3D0',
    accentLightHex: '#C9FBE0',
    accentTextHex: '#032B1B',
    pageBgHex: '#E9FFF2',
    surfaceTintHex: '#F2FFF7',
    heroOverlay:
      'linear-gradient(105deg, rgba(3,43,27,0.88) 0%, rgba(8,127,62,0.56) 52%, rgba(3,43,27,0.42) 100%)',
    appBgClass: 'bg-[#E9FFF2] text-[#087F3E]',
    menuPageBgClass: 'bg-gradient-to-b from-[#C9FBE0]/60 via-[#F2FFF7] to-[#E9FFF2]',
    headerBgClass: 'bg-[#087F3E]',
    headerBorderClass: 'border-[#A7F3D0]/60',
    navActiveClass: 'border-[#C9FBE0] text-[#C9FBE0]',
    pillIdleBgClass: 'bg-[#07934B]',
    pillIdleBorderClass: 'border-green-300/35 hover:border-[#C9FBE0]/70',
    pillActiveGradientClass: 'bg-gradient-to-b from-[#C9FBE0] to-[#A7F3D0]',
    pillActiveTextClass: 'text-[#032B1B]',
    accentTextClass: 'text-[#C9FBE0]',
    primaryTextClass: 'text-[#087F3E]',
    surfaceBorderClass: 'border-green-200',
    surfaceSoftBgClass: 'bg-[#F2FFF7]',
    primaryBtnGradientClass: 'bg-gradient-to-b from-[#0AA65A] to-[#087F3E]',
    offerBannerGradientClass: 'bg-gradient-to-r from-[#A7F3D0] via-[#C9FBE0] to-[#A7F3D0]',
    offerBannerBorderClass: 'border-[#D1FAE5]',
    offerBannerTextClass: 'text-[#032B1B]',
    menuHeaderGradientClass: 'bg-gradient-to-b from-[#0AA65A] to-[#087F3E]',
    menuHeaderBorderClass: 'border-[#A7F3D0]',
    menuHeaderSubTextClass: 'text-emerald-100',
    catActiveBarClass: 'bg-gradient-to-b from-[#C9FBE0] to-[#16A36A] text-[#032B1B]',
    catIdleBarClass: 'bg-gradient-to-b from-[#0AA65A] to-[#087F3E] text-white',
    catActiveCardClass: 'border-[#A7F3D0] ring-2 ring-[#C9FBE0]/70',
    catIdleCardClass: 'border-green-200 hover:border-green-600',
    dockBgClass: 'bg-[#087F3E]',
    dockBorderClass: 'border-[#A7F3D0]/60',
    dockTextClass: 'text-[#C9FBE0]',
    dockQrBtnClass: 'bg-gradient-to-b from-[#D1FAE5] via-[#16C784] to-[#087F3E] text-[#032B1B] border-[#D1FAE5]',
  },
  sky_blue: {
    id: 'sky_blue',
    nameAr: 'اللبني السماوي',
    nameEn: 'Sky Blue',
    nameFr: 'Bleu Ciel',
    nameDe: 'Himmelblau',
    nameRu: 'Небесно-голубой',
    descAr: 'درجات لبني هادئة ومنعشة مع أبيض ناعم',
    descEn: 'Soft airy sky blue with clean white highlights',
    primaryHex: '#147FA8',
    primaryDarkHex: '#0B5878',
    secondaryHex: '#45B8E6',
    accentHex: '#B9E9F8',
    accentLightHex: '#DDF5FC',
    accentTextHex: '#083B50',
    pageBgHex: '#EAF8FD',
    surfaceTintHex: '#F3FBFE',
    heroOverlay:
      'linear-gradient(105deg, rgba(8,59,80,0.88) 0%, rgba(20,127,168,0.56) 52%, rgba(8,59,80,0.42) 100%)',
    appBgClass: 'bg-[#EAF8FD] text-[#147FA8]',
    menuPageBgClass: 'bg-gradient-to-b from-[#DDF5FC]/60 via-[#F3FBFE] to-[#EAF8FD]',
    headerBgClass: 'bg-[#147FA8]',
    headerBorderClass: 'border-[#B9E9F8]/60',
    navActiveClass: 'border-[#DDF5FC] text-[#DDF5FC]',
    pillIdleBgClass: 'bg-[#2A9BC7]',
    pillIdleBorderClass: 'border-sky-300/35 hover:border-[#DDF5FC]/70',
    pillActiveGradientClass: 'bg-gradient-to-b from-[#DDF5FC] to-[#B9E9F8]',
    pillActiveTextClass: 'text-[#083B50]',
    accentTextClass: 'text-[#DDF5FC]',
    primaryTextClass: 'text-[#147FA8]',
    surfaceBorderClass: 'border-sky-200',
    surfaceSoftBgClass: 'bg-[#F3FBFE]',
    primaryBtnGradientClass: 'bg-gradient-to-b from-[#168DBA] to-[#147FA8]',
    offerBannerGradientClass: 'bg-gradient-to-r from-[#B9E9F8] via-[#DDF5FC] to-[#B9E9F8]',
    offerBannerBorderClass: 'border-[#DDF5FC]',
    offerBannerTextClass: 'text-[#083B50]',
    menuHeaderGradientClass: 'bg-gradient-to-b from-[#168DBA] to-[#147FA8]',
    menuHeaderBorderClass: 'border-[#B9E9F8]',
    menuHeaderSubTextClass: 'text-emerald-100',
    catActiveBarClass: 'bg-gradient-to-b from-[#DDF5FC] to-[#45B8E6] text-[#083B50]',
    catIdleBarClass: 'bg-gradient-to-b from-[#168DBA] to-[#147FA8] text-white',
    catActiveCardClass: 'border-[#B9E9F8] ring-2 ring-[#DDF5FC]/70',
    catIdleCardClass: 'border-sky-200 hover:border-sky-600',
    dockBgClass: 'bg-[#147FA8]',
    dockBorderClass: 'border-[#B9E9F8]/60',
    dockTextClass: 'text-[#DDF5FC]',
    dockQrBtnClass: 'bg-gradient-to-b from-[#DDF5FC] via-[#45B8E6] to-[#147FA8] text-[#083B50] border-[#DDF5FC]',
  },
  sunset_amber: {
    id: 'sunset_amber',
    nameAr: 'غروب العنبر والياقوت الدافئ',
    nameEn: 'Sunset Amber & Velvet',
    nameFr: 'Ambre Couchant & Velours',
    nameDe: 'Sonnenuntergang Amber',
    nameRu: 'Закатный Янтарь и Бархат',
    descAr: 'ألوان الغروب الساحلية الدافئة مع لمسات العنبر الذهبية',
    descEn: 'Warm resort sunset burgundy paired with glowing amber highlights',
    primaryHex: '#581C24',
    primaryDarkHex: '#3F1218',
    secondaryHex: '#D97706',
    accentHex: '#F59E0B',
    accentLightHex: '#FDE68A',
    accentTextHex: '#3F1218',
    pageBgHex: '#FFFBEB',
    surfaceTintHex: '#FEF7EE',
    heroOverlay:
      'linear-gradient(105deg, rgba(63,18,24,0.86) 0%, rgba(88,28,36,0.52) 52%, rgba(120,53,15,0.40) 100%)',
    appBgClass: 'bg-[#FFFBF2] text-[#451A20]',
    menuPageBgClass: 'bg-gradient-to-b from-[#FEF3C7]/60 via-[#FFFDF7] to-[#FEF2E4]',
    headerBgClass: 'bg-[#581C24]',
    headerBorderClass: 'border-[#F59E0B]/60',
    navActiveClass: 'border-[#FDE68A] text-[#FDE68A]',
    pillIdleBgClass: 'bg-[#732630]',
    pillIdleBorderClass: 'border-amber-200/35 hover:border-[#FDE68A]/70',
    pillActiveGradientClass: 'bg-gradient-to-b from-[#FDE68A] to-[#D97706]',
    pillActiveTextClass: 'text-[#3F1218]',
    accentTextClass: 'text-[#FDE68A]',
    primaryTextClass: 'text-[#581C24]',
    surfaceBorderClass: 'border-amber-200',
    surfaceSoftBgClass: 'bg-[#FEF7EE]',
    primaryBtnGradientClass: 'bg-gradient-to-b from-[#7C2D12] to-[#581C24]',
    offerBannerGradientClass: 'bg-gradient-to-r from-[#EA580C] via-[#FBBF24] to-[#EA580C]',
    offerBannerBorderClass: 'border-[#FEF3C7]',
    offerBannerTextClass: 'text-[#3F1218]',
    menuHeaderGradientClass: 'bg-gradient-to-b from-[#7C2D12] to-[#581C24]',
    menuHeaderBorderClass: 'border-[#FBBF24]',
    menuHeaderSubTextClass: 'text-amber-100',
    catActiveBarClass: 'bg-gradient-to-b from-[#FDE68A] to-[#D97706] text-[#3F1218]',
    catIdleBarClass: 'bg-gradient-to-b from-[#7C2D12] to-[#581C24] text-white',
    catActiveCardClass: 'border-[#D97706] ring-2 ring-[#FDE68A]/70',
    catIdleCardClass: 'border-amber-200 hover:border-amber-500',
    dockBgClass: 'bg-[#581C24]',
    dockBorderClass: 'border-[#F59E0B]/60',
    dockTextClass: 'text-[#FDE68A]',
    dockQrBtnClass: 'bg-gradient-to-b from-[#FDE68A] via-[#F59E0B] to-[#D97706] text-[#3F1218] border-[#FEF3C7]',
  },
  midnight_velvet: {
    id: 'midnight_velvet',
    nameAr: 'منتصف الليل الملكي والبلاتين',
    nameEn: 'Midnight Royal & Gold',
    nameFr: 'Minuit Royal & Or',
    nameDe: 'Mitternacht Royal & Gold',
    nameRu: 'Королевская Полночь и Золото',
    descAr: 'تصميم ليلي فخم بدرجات الأردواز الداكن والذهب الملكي',
    descEn: 'Sleek midnight slate architecture with refined gold contrast',
    primaryHex: '#0F172A',
    primaryDarkHex: '#020617',
    secondaryHex: '#334155',
    accentHex: '#EAB308',
    accentLightHex: '#FEF08A',
    accentTextHex: '#0F172A',
    pageBgHex: '#F1F5F9',
    surfaceTintHex: '#F8FAFC',
    heroOverlay:
      'linear-gradient(105deg, rgba(2,6,23,0.88) 0%, rgba(15,23,42,0.56) 52%, rgba(30,41,59,0.42) 100%)',
    appBgClass: 'bg-[#F1F5F9] text-[#0F172A]',
    menuPageBgClass: 'bg-gradient-to-b from-[#E2E8F0]/75 via-[#F8FAFC] to-[#EEF2F6]',
    headerBgClass: 'bg-[#0F172A]',
    headerBorderClass: 'border-[#EAB308]/60',
    navActiveClass: 'border-[#FEF08A] text-[#FEF08A]',
    pillIdleBgClass: 'bg-[#1E293B]',
    pillIdleBorderClass: 'border-slate-400/35 hover:border-[#FEF08A]/70',
    pillActiveGradientClass: 'bg-gradient-to-b from-[#FEF08A] to-[#CA8A04]',
    pillActiveTextClass: 'text-[#0F172A]',
    accentTextClass: 'text-[#FEF08A]',
    primaryTextClass: 'text-[#0F172A]',
    surfaceBorderClass: 'border-slate-200',
    surfaceSoftBgClass: 'bg-[#F8FAFC]',
    primaryBtnGradientClass: 'bg-gradient-to-b from-[#1E293B] to-[#0F172A]',
    offerBannerGradientClass: 'bg-gradient-to-r from-[#CA8A04] via-[#FEF08A] to-[#CA8A04]',
    offerBannerBorderClass: 'border-[#FEF9C3]',
    offerBannerTextClass: 'text-[#0F172A]',
    menuHeaderGradientClass: 'bg-gradient-to-b from-[#1E293B] to-[#0F172A]',
    menuHeaderBorderClass: 'border-[#EAB308]',
    menuHeaderSubTextClass: 'text-slate-300',
    catActiveBarClass: 'bg-gradient-to-b from-[#FEF08A] to-[#CA8A04] text-[#0F172A]',
    catIdleBarClass: 'bg-gradient-to-b from-[#1E293B] to-[#0F172A] text-white',
    catActiveCardClass: 'border-[#EAB308] ring-2 ring-[#FEF08A]/70',
    catIdleCardClass: 'border-slate-200 hover:border-slate-500',
    dockBgClass: 'bg-[#0F172A]',
    dockBorderClass: 'border-[#EAB308]/60',
    dockTextClass: 'text-[#FEF08A]',
    dockQrBtnClass: 'bg-gradient-to-b from-[#FEF08A] via-[#EAB308] to-[#A16207] text-[#0F172A] border-[#FEF9C3]',
  },
  ivory_espresso: {
    id: 'ivory_espresso',
    nameAr: 'بيسترو الإسبريسو والعاجي',
    nameEn: 'Ivory Bistro & Espresso',
    nameFr: 'Bistro Ivoire & Espresso',
    nameDe: 'Elfenbein-Bistro & Espresso',
    nameRu: 'Слоновая Кость и Эспрессо',
    descAr: 'طابع المقاهي الفاخرة بلون القهوة المحمصة والكريما الدافئة',
    descEn: 'Artisan coffeehouse roast espresso blended with warm cream tones',
    primaryHex: '#3E2723',
    primaryDarkHex: '#271714',
    secondaryHex: '#8D5524',
    accentHex: '#C68B45',
    accentLightHex: '#F6DFB9',
    accentTextHex: '#271714',
    pageBgHex: '#FAF6F0',
    surfaceTintHex: '#FDFBF7',
    heroOverlay:
      'linear-gradient(105deg, rgba(39,23,20,0.88) 0%, rgba(62,39,35,0.55) 52%, rgba(93,64,55,0.40) 100%)',
    appBgClass: 'bg-[#FAF6F0] text-[#3E2723]',
    menuPageBgClass: 'bg-gradient-to-b from-[#F3EADF] via-[#FDFBF7] to-[#F7EFE4]',
    headerBgClass: 'bg-[#3E2723]',
    headerBorderClass: 'border-[#C68B45]/65',
    navActiveClass: 'border-[#F6DFB9] text-[#F6DFB9]',
    pillIdleBgClass: 'bg-[#5D4037]',
    pillIdleBorderClass: 'border-amber-100/30 hover:border-[#F6DFB9]/70',
    pillActiveGradientClass: 'bg-gradient-to-b from-[#F6DFB9] to-[#C68B45]',
    pillActiveTextClass: 'text-[#271714]',
    accentTextClass: 'text-[#F6DFB9]',
    primaryTextClass: 'text-[#3E2723]',
    surfaceBorderClass: 'border-stone-200',
    surfaceSoftBgClass: 'bg-[#FDFBF7]',
    primaryBtnGradientClass: 'bg-gradient-to-b from-[#5D4037] to-[#3E2723]',
    offerBannerGradientClass: 'bg-gradient-to-r from-[#B87D3B] via-[#F3D5A5] to-[#B87D3B]',
    offerBannerBorderClass: 'border-[#FDF3E3]',
    offerBannerTextClass: 'text-[#271714]',
    menuHeaderGradientClass: 'bg-gradient-to-b from-[#5D4037] to-[#3E2723]',
    menuHeaderBorderClass: 'border-[#D49B54]',
    menuHeaderSubTextClass: 'text-amber-100',
    catActiveBarClass: 'bg-gradient-to-b from-[#F6DFB9] to-[#B87D3B] text-[#271714]',
    catIdleBarClass: 'bg-gradient-to-b from-[#5D4037] to-[#3E2723] text-white',
    catActiveCardClass: 'border-[#C68B45] ring-2 ring-[#F6DFB9]/70',
    catIdleCardClass: 'border-stone-200 hover:border-amber-700',
    dockBgClass: 'bg-[#3E2723]',
    dockBorderClass: 'border-[#C68B45]/65',
    dockTextClass: 'text-[#F6DFB9]',
    dockQrBtnClass: 'bg-gradient-to-b from-[#F6DFB9] via-[#D49B54] to-[#9E6727] text-[#271714] border-[#FDF3E3]',
  },
  coral_reef: {
    id: 'coral_reef',
    nameAr: 'الشعاب المرجانية واللازورد',
    nameEn: 'Coral Reef & Turquoise',
    nameFr: 'Récif Corail & Turquoise',
    nameDe: 'Korallenriff & Türkis',
    nameRu: 'Коралловый Риф и Бирюза',
    descAr: 'إطلالة صيفية مشرقة بالتركواز الصافي ولمسات المرجان الحيوية',
    descEn: 'Bright summer turquoise waters paired with vibrant coral highlights',
    primaryHex: '#0F4C5C',
    primaryDarkHex: '#093440',
    secondaryHex: '#0D9488',
    accentHex: '#FB8B24',
    accentLightHex: '#FED7AA',
    accentTextHex: '#093440',
    pageBgHex: '#F0FDFA',
    surfaceTintHex: '#F5FFFD',
    heroOverlay:
      'linear-gradient(105deg, rgba(9,52,64,0.86) 0%, rgba(15,76,92,0.48) 52%, rgba(13,148,136,0.36) 100%)',
    appBgClass: 'bg-[#F0FDFA] text-[#0F4C5C]',
    menuPageBgClass: 'bg-gradient-to-b from-[#CCFBF1]/60 via-[#F5FFFD] to-[#E6FFFA]',
    headerBgClass: 'bg-[#0F4C5C]',
    headerBorderClass: 'border-[#FB8B24]/70',
    navActiveClass: 'border-[#FED7AA] text-[#FED7AA]',
    pillIdleBgClass: 'bg-[#155E75]',
    pillIdleBorderClass: 'border-teal-200/35 hover:border-[#FED7AA]/70',
    pillActiveGradientClass: 'bg-gradient-to-b from-[#FED7AA] to-[#FB8B24]',
    pillActiveTextClass: 'text-[#093440]',
    accentTextClass: 'text-[#FED7AA]',
    primaryTextClass: 'text-[#0F4C5C]',
    surfaceBorderClass: 'border-teal-200',
    surfaceSoftBgClass: 'bg-[#F5FFFD]',
    primaryBtnGradientClass: 'bg-gradient-to-b from-[#0E7490] to-[#0F4C5C]',
    offerBannerGradientClass: 'bg-gradient-to-r from-[#F97316] via-[#FDBA74] to-[#F97316]',
    offerBannerBorderClass: 'border-[#FFEDD5]',
    offerBannerTextClass: 'text-[#093440]',
    menuHeaderGradientClass: 'bg-gradient-to-b from-[#0E7490] to-[#0F4C5C]',
    menuHeaderBorderClass: 'border-[#FB8B24]',
    menuHeaderSubTextClass: 'text-teal-100',
    catActiveBarClass: 'bg-gradient-to-b from-[#FED7AA] to-[#EA580C] text-[#093440]',
    catIdleBarClass: 'bg-gradient-to-b from-[#0E7490] to-[#0F4C5C] text-white',
    catActiveCardClass: 'border-[#FB8B24] ring-2 ring-[#FED7AA]/70',
    catIdleCardClass: 'border-teal-200 hover:border-teal-500',
    dockBgClass: 'bg-[#0F4C5C]',
    dockBorderClass: 'border-[#FB8B24]/70',
    dockTextClass: 'text-[#FED7AA]',
    dockQrBtnClass: 'bg-gradient-to-b from-[#FED7AA] via-[#FB8B24] to-[#E36414] text-[#093440] border-[#FFEDD5]',
  },
};

export function getAppTheme(themeId?: AppThemeId): AppThemePreset {
  if (themeId && themeId in APP_THEMES) {
    return APP_THEMES[themeId];
  }
  return APP_THEMES.emerald_marina;
}

export function getThemeDisplayName(theme: AppThemePreset, lang: Language): string {
  switch (lang) {
    case 'ar':
      return theme.nameAr;
    case 'fr':
      return theme.nameFr;
    case 'de':
      return theme.nameDe;
    case 'ru':
      return theme.nameRu;
    default:
      return theme.nameEn;
  }
}
