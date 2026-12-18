/**
 * Datos demo compartidos entre el backend mock (localStorage) y el seed real
 * de Prisma. Así las dos emisoras que se ven en el front son exactamente las
 * mismas que se insertan en la base de datos.
 *
 * Las contraseñas se guardan en texto plano AQUÍ solo porque el mock las
 * compara directamente. El seed real las hashea con scrypt antes de insertar.
 */
import { DEFAULT_SECTIONS, SECTION_LABELS, type SectionType, type Station, type ThemeConfig, type User } from './types/radio'

export interface DemoUserRecord extends User {
  password: string
}

export const SECTION_TYPES = Object.keys(SECTION_LABELS) as SectionType[]

export const DEMO_USERS: DemoUserRecord[] = [
  { id: 'usr_mateo', name: 'Mateo Rivas', email: 'mateo@hermano.fm', role: 'USER', password: 'demo1234', avatarUrl: null },
  { id: 'usr_valeria', name: 'Valeria Núñez', email: 'valeria@darwin.radio', role: 'USER', password: 'demo1234', avatarUrl: null },
  { id: 'usr_admin', name: 'Admin Global', email: 'admin@emisoras.app', role: 'SUPER_ADMIN', password: 'admin1234', avatarUrl: null },
]

const HERMANO_THEME: ThemeConfig = {
  primary: '#ff7a1f',
  secondary: '#ffc44d',
  accent: '#ff4d6d',
  background: '#0d0a09',
  surface: '#1a1412',
  text: '#fdf6ef',
  muted: '#b9a99b',
  headingFont: 'bebas',
  bodyFont: 'dm-sans',
  radius: 18,
  brandName: 'Hermano FM',
  logoUrl: null,
  heroImageUrl:
    'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=1800&q=80',
  heroOverlay: 0.68,
}

const DARWIN_THEME: ThemeConfig = {
  primary: '#2dd4bf',
  secondary: '#7dd3fc',
  accent: '#f472b6',
  background: '#04121a',
  surface: '#0b2029',
  text: '#ecfeff',
  muted: '#8fb0ba',
  headingFont: 'space-grotesk',
  bodyFont: 'inter',
  radius: 8,
  brandName: 'Darwin Radio',
  logoUrl: null,
  heroImageUrl:
    'https://images.unsplash.com/photo-1478737270239-2f02b77fc618?auto=format&fit=crop&w=1800&q=80',
  heroOverlay: 0.6,
}

export function seedStations(): Station[] {
  return [
    {
      id: 'stn_hermano',
      slug: 'hermano',
      name: 'Hermano FM',
      tagline: 'La radio que suena a casa. Música, voz y comunidad las 24 horas.',
      ownerId: 'usr_mateo',
      // Stream público de demostración (SomaFM). Sustituir por el Icecast propio.
      streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
      mountpoint: '/hermano',
      statusUrl: null,
      themeConfig: { ...HERMANO_THEME },
      sections: DEFAULT_SECTIONS.map((section) => ({ ...section })),
      city: 'Rosario, Argentina',
      timezone: 'America/Argentina/Buenos_Aires',
      createdAt: '2024-03-12T14:00:00.000Z',
      updatedAt: '2024-03-12T14:00:00.000Z',
      services: [
        { id: 'svc_h1', icon: 'mic', title: 'Locución comercial', description: 'Spots, jingles y cuñas grabadas con la calidez de nuestras voces para tu marca.' },
        { id: 'svc_h2', icon: 'disc', title: 'DJ y sesiones en vivo', description: 'Sets para eventos, fiestas patronales y transmisiones especiales desde el estudio.' },
        { id: 'svc_h3', icon: 'newspaper', title: 'Periodismo y móviles', description: 'Cobertura local con móviles en vivo, entrevistas y agenda comunitaria.' },
        { id: 'svc_h4', icon: 'podcast', title: 'Producción de podcast', description: 'Grabamos, editamos y publicamos tu podcast con estándares de radio profesional.' },
        { id: 'svc_h5', icon: 'calendar', title: 'Cobertura de eventos', description: 'Unidad móvil para ferias, deportes y celebraciones de la ciudad.' },
        { id: 'svc_h6', icon: 'headphones', title: 'Musicalización', description: 'Programación musical a medida para comercios, gimnasios y oficinas.' },
      ],
      bio: {
        headline: 'Voces que acompañan desde 2009',
        paragraphs: [
          'Hermano FM nació en un garaje de Rosario con un micrófono prestado y las ganas de hacer una radio distinta: cercana, luminosa y con la música como idioma común. Hoy llega a toda la región por streaming y sigue sonando como el primer día, en familia.',
          'Nuestro equipo reúne locutores, productores y periodistas que creen en el poder de la palabra. Cada programa se arma a pulso, con la comunidad como protagonista y una playlist que mezcla clásicos inolvidables con artistas emergentes.',
        ],
        highlights: [
          { label: 'Años al aire', value: '15' },
          { label: 'Oyentes diarios', value: '42 mil' },
          { label: 'Programas propios', value: '18' },
        ],
        imageUrl: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=1200&q=80',
      },
      schedule: [
        { id: 'sch_h1', day: 'monday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos', description: 'Música, clima y las noticias que importan para arrancar la semana.' },
        { id: 'sch_h2', day: 'monday', start: '12:00', end: '14:00', show: 'Mediodía en casa', host: 'Joaquín Pardo', description: 'Clásicos y pedidos de la audiencia para acompañar el almuerzo.' },
        { id: 'sch_h3', day: 'monday', start: '18:00', end: '21:00', show: 'Ruta 66', host: 'Sofi Aguirre', description: 'Rock de ayer y hoy, con agenda de recitales y nuevos talentos.' },
        { id: 'sch_h4', day: 'tuesday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos' },
        { id: 'sch_h5', day: 'tuesday', start: '16:00', end: '18:00', show: 'La sobremesa', host: 'Cami Duarte', description: 'Charla, humor y entrevistas en profundidad.' },
        { id: 'sch_h6', day: 'tuesday', start: '21:00', end: '23:00', show: 'Nocturno Indie', host: 'Sofi Aguirre', description: 'Lo mejor del indie nacional e internacional.' },
        { id: 'sch_h7', day: 'wednesday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos' },
        { id: 'sch_h8', day: 'wednesday', start: '12:00', end: '14:00', show: 'Mediodía en casa', host: 'Joaquín Pardo' },
        { id: 'sch_h9', day: 'wednesday', start: '18:00', end: '21:00', show: 'Ruta 66', host: 'Sofi Aguirre' },
        { id: 'sch_h10', day: 'thursday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos' },
        { id: 'sch_h11', day: 'thursday', start: '16:00', end: '18:00', show: 'La sobremesa', host: 'Cami Duarte' },
        { id: 'sch_h12', day: 'thursday', start: '21:00', end: '23:00', show: 'Nocturno Indie', host: 'Sofi Aguirre' },
        { id: 'sch_h13', day: 'friday', start: '07:00', end: '10:00', show: 'Buen día, Hermano', host: 'Maleja Ríos' },
        { id: 'sch_h14', day: 'friday', start: '18:00', end: '22:00', show: 'Viernes de barrio', host: 'Joaquín Pardo y Sofi Aguirre', description: 'Transmisión especial con público en vivo desde la plaza.' },
        { id: 'sch_h15', day: 'saturday', start: '10:00', end: '13:00', show: 'Sábado de mercado', host: 'Cami Duarte', description: 'La ciudad, sus ferias y su gente.' },
        { id: 'sch_h16', day: 'saturday', start: '20:00', end: '23:00', show: 'Karaoke radial', host: 'Maleja Ríos', description: 'Cantá con nosotros: llamadas en vivo y ranking de oyentes.' },
        { id: 'sch_h17', day: 'sunday', start: '09:00', end: '12:00', show: 'Desayuno lento', host: 'Joaquín Pardo', description: 'Acústicos y café para un domingo sin apuro.' },
        { id: 'sch_h18', day: 'sunday', start: '17:00', end: '20:00', show: 'Domingo de vinilos', host: 'Sofi Aguirre', description: 'Una hora, un disco: escuchamos obras completas.' },
      ],
    },
    {
      id: 'stn_darwin',
      slug: 'darwin',
      name: 'Darwin Radio',
      tagline: 'Ciencia, cultura y sonido en evolución. Una señal para mentes curiosas.',
      ownerId: 'usr_valeria',
      streamUrl: 'https://ice1.somafm.com/defcon-128-mp3',
      mountpoint: '/darwin',
      statusUrl: null,
      themeConfig: { ...DARWIN_THEME },
      sections: DEFAULT_SECTIONS.map((section) => ({ ...section })),
      city: 'Valparaíso, Chile',
      timezone: 'America/Santiago',
      createdAt: '2024-08-01T11:30:00.000Z',
      updatedAt: '2024-08-01T11:30:00.000Z',
      services: [
        { id: 'svc_d1', icon: 'radio', title: 'Divulgación científica', description: 'Programas semanales con investigadores, charlas abiertas y cápsulas de ciencia cotidiana.' },
        { id: 'svc_d2', icon: 'podcast', title: 'Podcast narrativo', description: 'Series documentales sonoras con guion, diseño de sonido y voz profesional.' },
        { id: 'svc_d3', icon: 'disc', title: 'DJ sets y electrónica', description: 'Sesiones en vivo de techno, ambient y experimentación para clubes y museos.' },
        { id: 'svc_d4', icon: 'newspaper', title: 'Entrevistas y periodismo', description: 'Cobertura cultural con enfoque crítico y mirada de futuro.' },
        { id: 'svc_d5', icon: 'megaphone', title: 'Talleres y charlas', description: 'Formación en radio, podcast y narrativa sonora para escuelas y colectivos.' },
        { id: 'svc_d6', icon: 'headphones', title: 'Curaduría sonora', description: 'Identidad sonora y playlists para espacios culturales y proyectos educativos.' },
      ],
      bio: {
        headline: 'Un laboratorio sonoro desde 2018',
        paragraphs: [
          'Darwin Radio empezó como un experimento universitario en Valparaíso: una señal dedicada a explicar el mundo con rigor y curiosidad. Con los años se convirtió en un laboratorio donde la ciencia, el arte sonoro y la cultura pop se encuentran sin solemnidad.',
          'Trabajamos con investigadores, músicos y estudiantes para traducir ideas complejas en experiencias auditivas memorables. Cada temporada estrena series documentales y abre el micrófono a quienes casi nunca tienen voz en los grandes medios.',
        ],
        highlights: [
          { label: 'Temporadas emitidas', value: '12' },
          { label: 'Países que nos escuchan', value: '27' },
          { label: 'Horas de archivo', value: '3.400' },
        ],
        imageUrl: 'https://images.unsplash.com/photo-1516280440614-37939bbacd81?auto=format&fit=crop&w=1200&q=80',
      },
      schedule: [
        { id: 'sch_d1', day: 'monday', start: '08:00', end: '10:00', show: 'Café con neuronas', host: 'Dra. Inés Salas', description: 'Divulgación científica para empezar la semana con preguntas nuevas.' },
        { id: 'sch_d2', day: 'monday', start: '18:00', end: '20:00', show: 'Bitácora Darwin', host: 'Tomás Arce', description: 'Expediciones, naturaleza y crisis climática.' },
        { id: 'sch_d3', day: 'tuesday', start: '08:00', end: '10:00', show: 'Café con neuronas', host: 'Dra. Inés Salas' },
        { id: 'sch_d4', day: 'tuesday', start: '19:00', end: '21:00', show: 'Frecuencia Futuro', host: 'Nina Cordero', description: 'Tecnología, inteligencia artificial y sociedad.' },
        { id: 'sch_d5', day: 'wednesday', start: '11:00', end: '13:00', show: 'Laboratorio sonoro', host: 'Bruno Vidal', description: 'Música concreta, field recordings y experimentación.' },
        { id: 'sch_d6', day: 'wednesday', start: '21:00', end: '23:00', show: 'Modo Nocturno', host: 'Nina Cordero', description: 'Ambient y electrónica para la madrugada.' },
        { id: 'sch_d7', day: 'thursday', start: '08:00', end: '10:00', show: 'Café con neuronas', host: 'Dra. Inés Salas' },
        { id: 'sch_d8', day: 'thursday', start: '18:00', end: '20:00', show: 'Bitácora Darwin', host: 'Tomás Arce' },
        { id: 'sch_d9', day: 'friday', start: '17:00', end: '20:00', show: 'Sesión Defcon', host: 'Bruno Vidal', description: 'DJ set de electrónica experimental transmitido en directo.' },
        { id: 'sch_d10', day: 'saturday', start: '11:00', end: '14:00', show: 'Taller de ondas', host: 'Dra. Inés Salas', description: 'Radio abierta con experimentos en vivo.' },
        { id: 'sch_d11', day: 'saturday', start: '22:00', end: '01:00', show: 'Club Darwin', host: 'Bruno Vidal', description: 'Sesión de club que cruza la medianoche.' },
        { id: 'sch_d12', day: 'sunday', start: '10:00', end: '13:00', show: 'Documental sonoro', host: 'Tomás Arce', description: 'Series completas para escuchar con auriculares.' },
        { id: 'sch_d13', day: 'sunday', start: '19:00', end: '21:00', show: 'Cartas al futuro', host: 'Nina Cordero', description: 'Voces jóvenes imaginan el mañana.' },
      ],
    },
  ]
}
