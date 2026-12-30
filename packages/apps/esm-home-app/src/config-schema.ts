import { Type, validator, validators } from '@openmrs/esm-framework';

export const configSchema = {
  leftNavMode: {
    _type: Type.String,
    _default: 'normal',
    _description:
      'Allows making the left nav bar always collapsed (even on large screens) or completely hidden on the home page.',
    _validators: [validators.oneOf(['normal', 'collapsed', 'hidden'])],
  },
  defaultDashboardPerRole: {
    _type: Type.Object,
    _default: {
      'Organizational: Registration Clerk': 'home',
    },
    _description:
      'Keys are user roles, values are names of dashboards (what goes in the URL after /home/). If a role\'s default dashboard is not configured here, "home" is the default.',
    _elements: {
      _type: Type.String,
    },
  },
  clinicalReferenceLinks: {
    _type: Type.Array,
    _description:
      'Third-party reference sites offered on the home page. These are not part of SIH Salus: they open in a new tab and the whole section is hidden while the browser is offline. Set to an empty array to remove it.',
    _elements: {
      label: {
        _type: Type.String,
        _description: 'Name of the site, shown as the link text. Keep it short: the links are compact.',
      },
      description: {
        _type: Type.String,
        _description:
          'A few words telling the clinician what the site is for. Say so here when the site is not in Spanish.',
      },
      url: {
        _type: Type.String,
        _description: 'Absolute https:// address. Relative paths would resolve inside SIH Salus.',
        _validators: [
          validator(
            (url) => typeof url === 'string' && url.startsWith('https://'),
            'must be an absolute https:// address',
          ),
        ],
      },
      icon: {
        _type: Type.String,
        _description:
          'Icon shown before the name, from the OpenMRS icon library. For example, "omrs-icon-medication". A plain link icon is used when it is empty or does not exist.',
        _default: '',
      },
    },
    // Opened one by one on 2026-12-23. gob.pe finds a collection by its number alone, so a wrong
    // number quietly opens another institution's page: check where an address lands.
    _default: [
      {
        label: 'Precios de medicamentos',
        description: 'Observatorio de DIGEMID',
        url: 'https://opm-digemid.minsa.gob.pe/',
        icon: 'omrs-icon-money',
      },
      {
        label: 'DIGEMID',
        description: 'Petitorio y registros',
        url: 'https://www.digemid.minsa.gob.pe/',
        icon: 'omrs-icon-medication',
      },
      {
        label: 'Normas técnicas',
        description: 'Ministerio de Salud',
        url: 'https://www.gob.pe/institucion/minsa/normas-legales?filter%5Bterms%5D=norma+t%C3%A9cnica+de+salud&filter%5Border%5D=publication_desc',
        icon: 'omrs-icon-document',
      },
      {
        label: 'SIS',
        description: 'Trámites y cobertura',
        url: 'https://www.gob.pe/sis',
        icon: 'omrs-icon-pedestrian-family',
      },
      {
        label: 'MDCalc',
        description: 'Calculadoras, en inglés',
        url: 'https://www.mdcalc.com/',
        icon: 'omrs-icon-calculator',
      },
      {
        label: 'Filtración glomerular',
        description: 'Calculadora CKD-EPI',
        url: 'https://www.kidney.org/es/profesionales/calculadora-tfg',
        icon: 'omrs-icon-chemistry',
      },
      {
        label: 'CIE-10',
        description: 'OMS, en inglés',
        url: 'https://icd.who.int/browse10/2019/en',
        icon: 'omrs-icon-table-of-contents',
      },
      {
        label: 'CIE-11',
        description: 'OMS, en español',
        url: 'https://icd.who.int/browse/latest-release/mms/es',
        icon: 'omrs-icon-tree-view--alt',
      },
      {
        label: 'Patrones de crecimiento',
        description: 'Tablas OMS, en inglés',
        url: 'https://www.who.int/tools/child-growth-standards/standards',
        icon: 'omrs-icon-chart-average',
      },
      {
        label: 'OPS',
        description: 'Temas y guías de salud',
        url: 'https://www.paho.org/es/temas',
        icon: 'omrs-icon-earth',
      },
    ],
  },
};

export interface ReferenceLink {
  label: string;
  description?: string;
  url: string;
  icon?: string;
}

export interface HomeConfig {
  leftNavMode: 'normal' | 'collapsed' | 'hidden';
  defaultDashboardPerRole: Record<string, string>;
  clinicalReferenceLinks: Array<ReferenceLink>;
}
