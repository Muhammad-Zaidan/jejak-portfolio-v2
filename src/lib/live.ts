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
      id: 'Unggah screenshot, keluar mockup dan video pendek buat dipamerkan. Gratis, semua diproses di browser.',
      en: 'Upload a screenshot, get a mockup and a short video to show it off. Free, all processed in the browser.',
    },
  },
  {
    name: 'KendaliLab',
    url: 'https://control-system-is-fun.vercel.app',
    icon: '/live/kendalilab.svg',
    tag: { id: 'Belajar sistem kendali dari nol', en: 'Control systems from zero' },
    desc: {
      id: 'Belajar sistem kendali pelan-pelan: materi bergambar, kuis, lalu coba menala PID dan LQR sendiri di E-Trainer.',
      en: 'Control systems step by step: illustrated lessons, quizzes, then tune PID and LQR yourself in the E-Trainer.',
    },
  },
  {
    name: 'LadderCircus',
    url: 'https://ladder-circus.vercel.app',
    icon: '/live/laddercircus.svg',
    tag: { id: 'Ladder PLC, simulasi di browser', en: 'PLC ladder in the browser' },
    desc: {
      id: 'Mulai dari template, susun ladder PLC, uji di simulator, lalu ekspor ke CX-Programmer, GX Works, atau Machine Expert.',
      en: 'Start from a template, build a PLC ladder, test it in the simulator, then export to CX-Programmer, GX Works or Machine Expert.',
    },
  },
  {
    name: 'GitHub Flex',
    url: 'https://github-flex-nine.vercel.app',
    icon: '/live/github-flex.svg',
    tag: { id: 'Kartu statistik GitHub siap pamer', en: 'A GitHub stats card to flex' },
    desc: {
      id: 'Ketik username GitHub, lihat peringkatnya, lalu bagikan kartu statistiknya.',
      en: 'Type a GitHub username, see its rank, then share the stats card.',
    },
  },
  {
    name: '3D Print Calc',
    url: 'https://3dprint-calc-fawn.vercel.app',
    icon: '/live/3dprint-calc.svg',
    tag: { id: 'Harga cetak 3D dari STL', en: '3D print prices from STL' },
    desc: {
      id: 'Unggah STL atau G-code, keluar rincian biaya filamen, listrik, dan tenaga, plus teks penawaran siap kirim.',
      en: 'Upload an STL or G-code file and get the filament, power and labour costs, plus a quote ready to send.',
    },
  },
  {
    name: 'PID Simulator',
    url: 'https://website-trainer-pid.vercel.app',
    icon: '/live/pid-simulator.svg',
    tag: { id: 'Main PID di osiloskop', en: 'Play with PID on a scope' },
    desc: {
      id: 'Atur Kp, Ki, Kd, lalu lihat responsnya di osiloskop. Ada beberapa plant siap pakai dan tombol gangguan.',
      en: 'Set Kp, Ki and Kd, then watch the response on the scope. Comes with ready-made plants and a disturbance button.',
    },
  },
  {
    name: 'SiVi',
    url: 'https://sivi-eta.vercel.app',
    icon: '/live/sivi.svg',
    tag: { id: 'CV rapi tanpa ribet', en: 'A tidy CV, no hassle' },
    desc: {
      id: 'Jawab beberapa pertanyaan atau impor dari LinkedIn, lalu unduh CV versi ATS atau kreatif. PDF atau Word, tanpa akun.',
      en: 'Answer a few questions or import from LinkedIn, then download an ATS or creative CV. PDF or Word, no account.',
    },
  },
  {
    name: 'Cetakan',
    url: 'https://manuscript-by-example.vercel.app',
    icon: '/live/cetakan.svg',
    tag: { id: 'Satu contoh format, naskah ikut', en: 'One sample, your text follows' },
    desc: {
      id: 'Kasih satu dokumen contoh, Cetakan meniru formatnya ke tulisanmu. Tanpa AI, gratis.',
      en: 'Give it one sample document and Cetakan copies its format onto your text. No AI, free.',
    },
  },  {
    name: 'KOMPAK Manual',
    url: 'https://kompak-manual.vercel.app',
    icon: '/live/kompak.png',
    tag: { id: 'Manual SCADA pengolahan limbah', en: 'Wastewater SCADA manual' },
    desc: {
      id: 'Buku manual SCADA pengolahan air limbah dari tim KOMPAK Polban. 10 bab, bisa dicari, ada versi Inggris.',
      en: 'The manual for the KOMPAK team\'s wastewater SCADA at Polban. 10 chapters, searchable, in Indonesian and English.',
    },
  },
]
