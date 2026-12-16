import type { LiveSite } from './site'

/**
 * The built-in list of sites that are already online, each with its own app icon (saved in public/live, so the grid
 * never depends on the other sites being up). The home page shows this until the owner saves a list in /admin/site;
 * the admin form starts from it too, so the first save keeps every site.
 */
export const defaultLive: LiveSite[] = [
  {
    name: 'CupOfMockup',
    url: 'https://cup-of-mockup.vercel.app',
    icon: '/live/cupofmockup.svg',
    tag: { id: 'Screenshot jadi mockup cantik', en: 'Screenshots into polished mockups' },
    desc: {
      id: 'Ubah screenshot biasa jadi mockup dan video pamer yang rapi. Gratis, jalan penuh di browser.',
      en: 'Turn plain screenshots into polished mockups and showcase videos. Free, runs fully in the browser.',
    },
  },
  {
    name: 'KendaliLab',
    url: 'https://control-system-is-fun.vercel.app',
    icon: '/live/kendalilab.svg',
    tag: { id: 'Belajar sistem kendali dari nol', en: 'Control systems from zero' },
    desc: {
      id: 'Belajar sistem kendali dari nol: materi bergambar, kuis, dan E-Trainer untuk menala PID dan LQR.',
      en: 'Learn control systems from zero: illustrated lessons, quizzes and an E-Trainer to tune PID and LQR.',
    },
  },
  {
    name: 'LadderCircus',
    url: 'https://ladder-circus.vercel.app',
    icon: '/live/laddercircus.svg',
    tag: { id: 'Ladder PLC, simulasi di browser', en: 'PLC ladder in the browser' },
    desc: {
      id: 'Susun program ladder PLC dari template, simulasikan di browser, lalu ekspor ke CX-Programmer, GX Works, atau Machine Expert.',
      en: 'Build PLC ladder programs from templates, simulate them in the browser, then export to CX-Programmer, GX Works or Machine Expert.',
    },
  },
  {
    name: 'GitHub Flex',
    url: 'https://github-flex-nine.vercel.app',
    icon: '/live/github-flex.svg',
    tag: { id: 'Kartu statistik GitHub siap pamer', en: 'A GitHub stats card to flex' },
    desc: {
      id: 'Masukkan username GitHub, dapat peringkat dan kartu statistik yang siap dibagikan.',
      en: 'Drop a GitHub username, get a rank and a stats card ready to share.',
    },
  },
  {
    name: '3D Print Calc',
    url: 'https://3dprint-calc-fawn.vercel.app',
    icon: '/live/3dprint-calc.svg',
    tag: { id: 'Harga cetak 3D dari STL', en: '3D print prices from STL' },
    desc: {
      id: 'Hitung harga cetak 3D dari file STL atau G-code: filamen, listrik, tenaga, sampai teks penawaran.',
      en: 'Price 3D prints from STL or G-code: filament, power, labour, right up to a ready-made quote.',
    },
  },
  {
    name: 'PID Simulator',
    url: 'https://website-trainer-pid.vercel.app',
    icon: '/live/pid-simulator.svg',
    tag: { id: 'Main PID di osiloskop', en: 'Play with PID on a scope' },
    desc: {
      id: 'Simulator kendali PID dengan osiloskop, beberapa plant siap pakai, dan tombol gangguan.',
      en: 'A PID control simulator with an oscilloscope, ready-made plants and a disturbance button.',
    },
  },
  {
    name: 'SiVi',
    url: 'https://sivi-eta.vercel.app',
    icon: '/live/sivi.svg',
    tag: { id: 'CV rapi tanpa ribet', en: 'A tidy CV, no hassle' },
    desc: {
      id: 'Jawab pertanyaan singkat, impor dari LinkedIn, lalu unduh CV ATS atau kreatif dalam PDF atau Word. Tanpa akun.',
      en: 'Answer a few short questions or import from LinkedIn, then download an ATS or creative CV as PDF or Word. No account.',
    },
  },
  {
    name: 'Cetakan',
    url: 'https://manuscript-by-example.vercel.app',
    icon: '/live/cetakan.svg',
    tag: { id: 'Satu contoh format, naskah ikut', en: 'One sample, your text follows' },
    desc: {
      id: 'Pelajari format dari satu dokumen contoh, lalu cetak ulang tulisanmu persis seperti itu. Tanpa AI, gratis.',
      en: 'Learn the format from one sample document, then reprint your writing to match it exactly. No AI, free.',
    },
  },  {
    name: 'KOMPAK Manual',
    url: 'https://kompak-manual.vercel.app',
    icon: '/live/kompak.png',
    tag: { id: 'Manual SCADA pengolahan limbah', en: 'Wastewater SCADA manual' },
    desc: {
      id: 'Buku manual SCADA pengolahan air limbah dari tim KOMPAK Polban: 10 bab, pencarian, dua bahasa, dan mode gelap.',
      en: 'The user manual for the KOMPAK team’s wastewater SCADA at Polban: 10 chapters, search, two languages and dark mode.',
    },
  },
]
