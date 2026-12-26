export type Lang = "id" | "en" | "ar";
type Text = Record<Lang, string>;
export type Page = { path: string; title: Text; keywords: string; menu?: boolean };
const p = (path: string, id: string, en: string, ar: string, keywords = "", menu = true): Page =>
  ({ path, title: { id, en, ar }, keywords, menu });

// Tambah halaman di sini: menu, pencarian, dan route ikut otomatis
export const pages: Page[] = [
  p("tentang", "Tentang", "About", "نبذة", "profil biodata"),
  p("artikel", "Artikel", "Articles", "المقالات", "kumpulan artikel tulisan blog"),
  p("skill", "Skill", "Skills", "المهارات", "keahlian kemampuan"),
  p("kontak", "Kontak & Layanan", "Contact & Services", "التواصل والخدمات", "email jasa"),
  p("foto", "Foto", "Photos", "الصور", "galeri"),
  p("video", "Video", "Videos", "الفيديو", "galeri"),
  p("artikel/terbaru", "Artikel Terbaru", "Latest Articles", "أحدث المقالات", "artikel baru", false),
  p("artikel/pilihan", "Artikel Pilihan", "Featured Articles", "مقالات مختارة", "artikel favorit", false),
];

export const dict = {
  id: { home: "Beranda", search: "Cari halaman…", empty: "Tidak ada halaman yang cocok dengan pencarian Anda.", clear: "Hapus pencarian", theme: "Ganti tema", menu: "Buka menu", close: "Tutup", nav: "Navigasi utama", how: "Bagaimana sistem website ini bekerja", language: "Bahasa", soon: "Halaman ini sedang disiapkan.",
    info: ["Struktur: navbar berada di layout, tiap halaman punya alamat sendiri.", "Navigasi: menu dan pencarian membaca satu daftar halaman.", "Teknologi: Next.js, React, TypeScript, dan CSS tanpa library tambahan.", "Fitur: pilihan tema dan bahasa disimpan di browser Anda."] },
  en: { home: "Home", search: "Search pages…", empty: "No pages match your search.", clear: "Clear search", theme: "Switch theme", menu: "Open menu", close: "Close", nav: "Main navigation", how: "How this website works", language: "Language", soon: "This page is being prepared.",
    info: ["Structure: the navbar lives in the layout and each page has its own address.", "Navigation: the menu and search read one page list.", "Technology: Next.js, React, TypeScript and CSS with no extra libraries.", "Features: your theme and language are saved in your browser."] },
  ar: { home: "الرئيسية", search: "ابحث في الصفحات…", empty: "لا توجد صفحات مطابقة لبحثك.", clear: "مسح البحث", theme: "تغيير المظهر", menu: "فتح القائمة", close: "إغلاق", nav: "التنقل الرئيسي", how: "كيف يعمل هذا الموقع", language: "اللغة", soon: "هذه الصفحة قيد الإعداد.",
    info: ["البنية: شريط التنقل ثابت ولكل صفحة عنوانها الخاص.", "التنقل: القائمة والبحث يقرآن قائمة صفحات واحدة.", "التقنيات: Next.js وReact وTypeScript وCSS دون مكتبات إضافية.", "الميزات: يُحفظ المظهر واللغة في متصفحك."] },
};
