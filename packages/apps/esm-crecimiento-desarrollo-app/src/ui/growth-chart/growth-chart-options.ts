import { type LineChartOptions, ScaleTypes } from '@carbon/charts';
import type { TFunction } from 'i18next';

import type { GrowthChartPoint } from './growth-chart-utils';

interface BuildGrowthChartOptionsParams {
  t: TFunction;
  locale?: string;
  chartTitle: string;
  colorScale: Record<string, string>;
  translatedXAxisLabel: string;
  translatedYAxisLabel: string;
  tooltipHtml: (datum: GrowthChartPoint | undefined) => string;
  yDomain: [number, number];
}

// Lines and the legend ask for their color without a datum, or with the whole series.
const isReferencePoint = (datum: GrowthChartPoint | GrowthChartPoint[] | undefined) =>
  Boolean(datum) && !Array.isArray(datum) && !datum.isPatientMeasurement;

export function buildGrowthChartOptions({
  t,
  locale,
  chartTitle,
  colorScale,
  translatedXAxisLabel,
  translatedYAxisLabel,
  tooltipHtml,
  yDomain,
}: BuildGrowthChartOptionsParams): LineChartOptions {
  return {
    title: chartTitle,
    locale: {
      code: locale,
      translations: {
        toolbar: {
          exportAsCSV: t('chartExportCSV', 'Export as CSV'),
          exportAsPNG: t('chartExportPNG', 'Export as PNG'),
          zoomIn: t('chartZoomIn', 'Zoom in'),
          zoomOut: t('chartZoomOut', 'Zoom out'),
          resetZoom: t('chartResetZoom', 'Reset zoom'),
          moreOptions: t('chartMoreOptions', 'More options'),
          makeFullScreen: t('chartFullscreen', 'Make fullscreen'),
          exitFullScreen: t('chartExitFullscreen', 'Exit fullscreen'),
        },
      },
    },
    axes: {
      bottom: {
        title: translatedXAxisLabel,
        mapsTo: 'date',
        scaleType: ScaleTypes.LINEAR,
      },
      left: {
        title: translatedYAxisLabel,
        mapsTo: 'value',
        scaleType: ScaleTypes.LINEAR,
        domain: yDomain,
      },
    },
    legend: { enabled: true },
    tooltip: {
      customHTML: (tooltipData: GrowthChartPoint[]) => tooltipHtml(tooltipData[0]),
    },
    toolbar: {
      enabled: true,
      numberOfIcons: 4,
      controls: [
        { type: 'Zoom in' },
        { type: 'Zoom out' },
        { type: 'Reset zoom' },
        { type: 'Export as CSV' },
        { type: 'Export as PNG' },
        { type: 'Make fullscreen' },
      ],
    },
    // Carbon's zoomBar aggregates the domain with getTime(); this chart's domain is numeric age/length data.
    zoomBar: {
      top: {
        enabled: false,
      },
    },
    height: '400px',
    // Each reference curve has a value per month or half centimetre. Drawn as dots they hide the
    // measurements of the child, so they stay transparent and only answer to the pointer.
    points: { enabled: true, radius: 4 },
    getIsFilled: () => true,
    getFillColor: (_group, _label, datum, color) => (isReferencePoint(datum) ? 'transparent' : (color ?? '')),
    getStrokeColor: (_group, _label, datum, color) => (isReferencePoint(datum) ? 'transparent' : (color ?? '')),
    color: {
      scale: colorScale,
    },
  };
}
