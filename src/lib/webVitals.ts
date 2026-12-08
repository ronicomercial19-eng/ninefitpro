import { onCLS, onINP, onLCP, type MetricWithAttribution } from 'web-vitals/attribution';
import { performanceRoute, performanceTarget } from './performanceContext';

type Sample = Record<string, string | number | null>;
declare global { interface Window { __NINE_VITALS__?: Sample[]; } }

export function installWebVitals() {
  const entryRoute = performanceRoute(location.pathname);
  const samples = window.__NINE_VITALS__ = [];
  const report = (metric: MetricWithAttribution) => {
    const sample: Sample = {
      release: __APP_RELEASE__, name: metric.name, value: metric.value,
      metric_id: metric.id, rating: metric.rating,
      entry_route: entryRoute, report_route: performanceRoute(location.pathname),
      scope: 'document', device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'pointer',
    };
    if (metric.name === 'INP') {
      const a = metric.attribution;
      Object.assign(sample, { target: performanceTarget(a.interactionTargetElement), input_delay: a.inputDelay,
        processing_duration: a.processingDuration, presentation_delay: a.presentationDelay, interaction_type: a.interactionType });
    } else if (metric.name === 'LCP') {
      const a = metric.attribution;
      Object.assign(sample, { target: performanceTarget(a.lcpEntry?.element), ttfb: a.timeToFirstByte,
        resource_delay: a.resourceLoadDelay, resource_duration: a.resourceLoadDuration, render_delay: a.elementRenderDelay });
    } else if (metric.name === 'CLS') {
      Object.assign(sample, { target: performanceTarget(metric.attribution.largestShiftSource?.node), largest_shift: metric.attribution.largestShiftValue ?? 0 });
    }
    // Bounded in-memory diagnostics. No anonymous calls to the authenticated Hub.
    samples.push(sample);
    if (samples.length > 30) samples.shift();
    window.dispatchEvent(new CustomEvent('9fit:web-vital', { detail: sample }));
  };
  onLCP(report, { reportAllChanges: true });
  onINP(report, { reportAllChanges: true });
  onCLS(report, { reportAllChanges: true });
}
