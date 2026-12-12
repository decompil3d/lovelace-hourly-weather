/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  ActionHandlerEvent,
  FrontendLocaleData,
  HomeAssistant,
  LovelaceCardEditor,
  TimeFormat,
  formatNumber,
  getLovelace,
  handleAction,
  hasAction,
  hasConfigOrEntityChanged,
} from 'custom-card-helpers'; // This is a community maintained npm module with common helper functions/types. https://github.com/custom-cards/custom-card-helpers
import { isValidCssColor } from 'is-valid-css-color';
import { CSSResultGroup, LitElement, PropertyValues, TemplateResult, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { until } from 'lit/directives/until.js';

import { version } from '../package.json';
import { actionHandler } from './action-handler-directive';
import { DAY_NIGHT_VARIANTS, ICONS, LABELS } from './conditions';
import { DIRECTIONS } from './directions';
import { getLocalizer } from './localize/localize';
import { isDaytime } from './solar';
import type {
  ColorConfig,
  ColorDefinition,
  ColorMap,
  ColorObject,
  ColorSettings,
  Condition,
  ConditionSpan,
  DisplayCondition,
  ForecastEvent,
  ForecastSegment,
  ForecastServiceCallResult,
  ForecastType,
  HourlyWeatherCardConfig,
  LocalizerLastSettings,
  RenderTemplateResult,
  SegmentPrecipitation,
  SegmentTemperature,
  SegmentWind
} from './types';
import { WeatherBar } from './weather-bar';
customElements.define('weather-bar', WeatherBar);

// Naive localizer is used before we can get at card configuration data
const naiveLocalizer = getLocalizer(void 0, void 0);
// Heuristic width budget for one time/temperature label column, including a gap
// between labels. 56 px keeps typical labels readable without measuring text.
const AUTO_LABEL_MIN_WIDTH_PX = 56;
// ha-card's .card-content has 16 px of padding on each side of the weather bar.
const CARD_CONTENT_HORIZONTAL_PADDING_PX = 2 * 16;

const INITIAL_FORECAST_RECOVERY_DELAY_MS = 1500;
const FORECAST_RECOVERY_RETRY_MS = 30000;
const FORECAST_STALE_AFTER_MS = 35 * 60 * 1000;

/* eslint no-console: 0 */
console.info(
  `%c  HOURLY-WEATHER-CARD \n%c  ${naiveLocalizer('common.version')} ${version}    `,
  'color: orange; font-weight: bold; background: black',
  'color: white; font-weight: bold; background: dimgray',
);

// This puts your card into the UI card picker dialog
(window as any).customCards = (window as any).customCards || [];
(window as any).customCards.push({
  type: 'hourly-weather',
  name: naiveLocalizer('common.title_card'),
  description: naiveLocalizer('common.description'),
});

@customElement('hourly-weather')
export class HourlyWeatherCard extends LitElement {
  public static async getConfigElement(): Promise<LovelaceCardEditor> {
    await import('./editor');
    return document.createElement('hourly-weather-editor');
  }

  public static getStubConfig(): Record<string, unknown> {
    return {};
  }

  // TODO Add any properities that should cause your element to re-render here
  // https://lit.dev/docs/components/properties/
  @property({ attribute: false }) public hass!: HomeAssistant;

  @state() private config!: HourlyWeatherCardConfig;

  @state() private renderedConfig!: Promise<HourlyWeatherCardConfig>;

  @state() private forecastEvent?: ForecastEvent;
  @state() private subscribedToForecast?: Promise<() => void>;
  @state() private observedWidth = 0;

  private resizeObserver?: ResizeObserver;

  private forecastRecoveryTimer?: number;
  private forecastRecoveryPending = false;
  private lastValidForecastAt?: number;

  private configRenderPending = false;

  private templateRenderVersion = 0;
  private templateSubscriptions: Array<Promise<() => void>> = [];

  private localizer?: ReturnType<typeof getLocalizer> = void 0;
  private localizerLastSettings: LocalizerLastSettings = {
    configuredLanguage: void 0,
    haServerLanguage: void 0
  };

  private _labels = LABELS;
  private labelsLocalized = false;

  private _directions = Object.keys(DIRECTIONS);
  private directionsLocalized = false;

  private localize(string: string, search = '', replace = ''): string {
    if (!this.localizer ||
      this.localizerSettingsChanged) {
      this.localizer = getLocalizer(this.config?.language, this.hass?.locale?.language);
      this.localizerLastSettings.configuredLanguage = this.config?.language;
      this.localizerLastSettings.haServerLanguage = this.hass?.locale?.language;
      this.labelsLocalized = false;
      this.directionsLocalized = false;
    }

    return this.localizer(string, search, replace);
  }

  private get localizerSettingsChanged() {
    return this.localizerLastSettings.configuredLanguage !== this.config?.language ||
      this.localizerLastSettings.haServerLanguage !== this.hass?.locale?.language;
  }

  private get labels() {
    if (!this.labelsLocalized || this.localizerSettingsChanged) {
      this._labels = Object.fromEntries(Object.entries(LABELS).map(([key, msg]) => [key, this.localize(msg)])) as typeof LABELS;
      this.labelsLocalized = true;
    }
    return this._labels;
  }

  private get directions(): Array<string> {
    if (!this.directionsLocalized || this.localizerSettingsChanged) {
      this._directions = Object.values(DIRECTIONS).map((msg) => this.localize(msg));
      // Add North to the end for values approaching 360 degrees.
      this._directions.push(this._directions[0]);
      this.directionsLocalized = true;
    }
    return this._directions;
  }

  private unsubscribeForecastEvents() {
    if (this.subscribedToForecast) {
      const subscription = this.subscribedToForecast;
      this.subscribedToForecast = undefined;
      Promise.resolve(subscription).then((unsub) => unsub()).catch(() => void 0);
    }
  }

  private hasUsableForecast(forecast: ForecastSegment[] | null | undefined): forecast is ForecastSegment[] {
    return Array.isArray(forecast) && forecast.length > 0;
  }

  private acceptForecastEvent(event: ForecastEvent): boolean {
    if (!this.hasUsableForecast(event?.forecast)) {
      this.scheduleForecastRecovery(this.getForecastRecoveryDelay());
      return false;
    }

    // Ignore transient empty subscription updates so a refresh cannot replace
    // a working card with a zero-height pending render.
    this.forecastEvent = event;
    this.lastValidForecastAt = Date.now();
    this.scheduleForecastRecovery(FORECAST_STALE_AFTER_MS);
    return true;
  }

  private getForecastRecoveryDelay(): number {
    if (this.lastValidForecastAt === undefined) {
      return INITIAL_FORECAST_RECOVERY_DELAY_MS;
    }

    const forecastAge = Date.now() - this.lastValidForecastAt;
    return Math.max(0, FORECAST_STALE_AFTER_MS - forecastAge);
  }

  private stopForecastRecovery() {
    if (this.forecastRecoveryTimer !== undefined) {
      window.clearTimeout(this.forecastRecoveryTimer);
      this.forecastRecoveryTimer = undefined;
    }
  }

  private scheduleForecastRecovery(delayMs: number) {
    this.stopForecastRecovery();
    if (!this.isConnected || !this.hass || !this.config?.entity || !this.hassSupportsForecastEvents()) {
      return;
    }

    this.forecastRecoveryTimer = window.setTimeout(() => {
      this.forecastRecoveryTimer = undefined;
      void this.recoverForecast();
    }, delayMs);
  }

  private async recoverForecast() {
    if (this.forecastRecoveryPending || !this.isConnected || !this.hass?.callWS || !this.config?.entity) {
      return;
    }

    if (!this.subscribedToForecast) {
      await this.subscribeToForecastEvents();
    }

    const recoveryDelay = this.getForecastRecoveryDelay();
    if (this.lastValidForecastAt !== undefined && recoveryDelay > 0) {
      this.scheduleForecastRecovery(recoveryDelay);
      return;
    }

    const entityId = this.config.entity;
    const forecastType = this.getIdealForecastType();
    this.forecastRecoveryPending = true;

    try {
      const result = await this.hass.callWS<ForecastServiceCallResult>({
        type: 'call_service',
        domain: 'weather',
        service: 'get_forecasts',
        service_data: { type: forecastType },
        target: { entity_id: entityId },
        return_response: true,
      });
      const response = result.response ?? result.service_response;
      const forecast = response?.[entityId]?.forecast;
      if (this.hasUsableForecast(forecast)) {
        this.acceptForecastEvent({ type: forecastType, forecast });
        return;
      }
    } catch (error) {
      console.warn('[hourly-weather] forecast recovery failed', error);
    } finally {
      this.forecastRecoveryPending = false;
    }

    this.scheduleForecastRecovery(FORECAST_RECOVERY_RETRY_MS);
  }

  private async subscribeToForecastEvents() {
    this.unsubscribeForecastEvents();
    if (!this.isConnected || !this.hass || !this.config || !this.config.entity || !this.hassSupportsForecastEvents() || !this.config.entity.startsWith('weather.')) {
      return;
    }

    const forecastType = this.getIdealForecastType();
    try {
      const subscription = this.hass.connection.subscribeMessage<ForecastEvent>(
        evt => this.acceptForecastEvent(evt),
        {
          type: 'weather/subscribe_forecast',
          forecast_type: forecastType,
          entity_id: this.config.entity
        });
      this.subscribedToForecast = subscription;
      subscription.catch((error) => {
        if (this.subscribedToForecast === subscription) {
          this.subscribedToForecast = undefined;
        }
        console.warn('[hourly-weather] forecast subscription failed', error);
        this.scheduleForecastRecovery(0);
      });
      this.scheduleForecastRecovery(
        this.hasUsableForecast(this.forecastEvent?.forecast)
          ? this.getForecastRecoveryDelay()
          : INITIAL_FORECAST_RECOVERY_DELAY_MS
      );
    } catch (error) {
      console.warn('[hourly-weather] could not subscribe to forecast updates', error);
      this.scheduleForecastRecovery(0);
    }
  }

  private getIdealForecastType(): ForecastType {
    if (this.config?.forecast_type) {
      return this.config.forecast_type;
    }
    if (!this.config?.entity) {
      return 'hourly';
    }
    const state = this.hass.states[this.config.entity];
    if (!state) {
      return 'hourly';
    }
    const supportedFeatures = state.attributes.supported_features;
    if (!supportedFeatures) {
      return 'hourly';
    }
    if (supportedFeatures & 0x2) {
      return 'hourly';
    }
    if (supportedFeatures & 0x4) {
      return 'twice_daily';
    }
    return 'daily';
  }

  // https://lit.dev/docs/components/properties/#accessors-custom
  public setConfig(config: HourlyWeatherCardConfig): void {
    if (!config) {
      throw new Error(this.localize('common.invalid_configuration'));
    }

    if (!config.entity) {
      throw new Error(this.localize('errors.missing_entity'));
    }

    if (config.label_spacing) {
      const numLabelSpacing = parseInt(config.label_spacing, 10);
      if (!Number.isNaN(numLabelSpacing) && (numLabelSpacing < 1)) {
        throw new Error(this.localize('errors.must_be_positive_int'));
      }
    }

    if (config.test_gui) {
      getLovelace().setEditMode(true);
    }

    this.config = {
      name: this.localize('common.title'),
      ...config,
    };

    this.triggerConfigRender();
  }

  private triggerConfigRender(): void {
    this.unsubscribeTemplates();
    if (!this.isConnected || !this.hass?.connection) {
      // Wait until the card is connected and the HASS connection is ready.
      this.configRenderPending = true;
      return;
    }
    this.configRenderPending = false;
    this.renderedConfig = this.renderConfig();
  }

  private unsubscribeTemplates(): void {
    this.templateRenderVersion++;
    for (const subscription of this.templateSubscriptions) {
      subscription.then(unsubscribe => unsubscribe()).catch(() => void 0);
    }
    this.templateSubscriptions = [];
  }

  private async renderConfig(): Promise<HourlyWeatherCardConfig> {
    const { config } = this;
    if (!config) return config;
    const rendered = { ...config };
    const version = this.templateRenderVersion;
    let ready = false;
    const keys = ['num_segments', 'offset', 'label_spacing', 'name'] as const;
    // Wait only for each template's first result. Subscription callbacks stay
    // active after Promise.all resolves and publish later results below.
    await Promise.all(keys.map(key => this.renderTemplate(config[key], version, value => {
      rendered[key] = value;
      if (ready) {
        this.renderedConfig = Promise.resolve({ ...rendered });
      }
    })));
    ready = true;
    return rendered;
  }

  private async renderTemplate(raw: string | undefined, version: number, update: (value: string) => void): Promise<void> {
    if (!raw || typeof raw !== 'string' || !raw.includes('{{')) return;
    return new Promise(resolve => {
      const subscription = this.hass.connection.subscribeMessage<RenderTemplateResult>(
        msg => {
          if (version !== this.templateRenderVersion) return;
          update(msg.result);
          resolve();
        },
        {
          type: 'render_template',
          template: raw
        }
      );
      this.templateSubscriptions.push(subscription);
      subscription.catch(error => console.warn('[hourly-weather] template subscription failed', error));
    });
  }

  public connectedCallback(): void {
    super.connectedCallback();
    this.triggerConfigRender();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(entries => {
        const width = Math.round(entries[0]?.contentRect.width ?? 0);
        if (width > 0 && width !== this.observedWidth) {
          this.observedWidth = width;
        }
      });
      this.resizeObserver.observe(this);
    }
    if (this.hasUpdated) {
      this.subscribeToForecastEvents();
    }
  }

  public disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    this.stopForecastRecovery();
    this.unsubscribeForecastEvents();
    this.unsubscribeTemplates();
  }

  // https://lit.dev/docs/components/lifecycle/#reactive-update-cycle-performing
  protected shouldUpdate(changedProps: PropertyValues): boolean {
    if (!this.config) {
      return false;
    }

    if (changedProps.has('observedWidth') || changedProps.has('renderedConfig')) {
      return true;
    }

    if (changedProps.has('hass')) {
      const oldHass = changedProps.get('hass') as HomeAssistant;
      if (oldHass && this.hass && JSON.stringify(oldHass.locale) !== JSON.stringify(this.hass.locale)) {
        // Locale changed, so we must re-render
        return true;
      }
    }

    return hasConfigOrEntityChanged(this, changedProps, false);
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);

    if (this.hass?.connection && this.configRenderPending) {
      this.configRenderPending = false;
      this.triggerConfigRender();
    }
    const previousConfig = changedProps.get('config') as HourlyWeatherCardConfig | undefined;
    const entityChanged = changedProps.has('config') &&
      this.config?.entity !== previousConfig?.entity;
    const forecastTypeChanged = changedProps.has('config') &&
      this.config?.forecast_type !== previousConfig?.forecast_type;

    if (entityChanged || forecastTypeChanged) {
      this.forecastEvent = undefined;
      this.lastValidForecastAt = undefined;
    }
    if (!this.subscribedToForecast || entityChanged || forecastTypeChanged) {
      this.subscribeToForecastEvents();
    }
  }

  private getForecast(): { forecast: ForecastSegment[] | undefined, pending: boolean } {
    const pending = !this.forecastEvent?.forecast && this.hassSupportsForecastEvents();
    const forecast = this.forecastEvent?.forecast ?? this.hass?.states[this.config.entity]?.attributes.forecast;
    return { forecast, pending };
  }

  private hassSupportsForecastEvents(): boolean {
    return !!(this.hass?.services?.weather?.get_forecasts) || !!(this.hass?.services?.weather?.get_forecast);
  }

  // https://lit.dev/docs/components/rendering/
  protected render(): TemplateResult | void {
    // Block rendering until templates are rendered
    return html`${until(this.renderCore(), html``)}`;
  }

  private async renderCore(): Promise<TemplateResult | void> {
    const config = await this.renderedConfig;

    if (!config) {
      return;
    }

    const entityId: string = config.entity;
    const state = this.hass.states[entityId];
    if (!state) {
      return await this._showError(this.localize('errors.check_entity'));
    }

    const { forecast: forecastOnly, pending } = this.getForecast();
    const currentWeather = config.show_current
      ? this.getCurrentWeatherSegment(state, forecastOnly)
      : undefined;
    const upcomingForecast = forecastOnly && currentWeather
      ? forecastOnly.filter(segment => this.isAfterCurrentWeather(segment, currentWeather))
      : forecastOnly;
    const hasCurrentSegment = !!(upcomingForecast && currentWeather);
    const forecast = hasCurrentSegment
      ? [currentWeather, ...upcomingForecast]
      : upcomingForecast;
    const windSpeedUnit = state.attributes.wind_speed_unit ?? '';
    const precipitationUnit = state.attributes.precipitation_unit ?? '';
    const numSegments = this.parseInteger(config.num_segments ?? config.num_hours ?? 12);
    const offset = this.parseInteger(config.offset ?? 0);
    const configuredLabelSpacing = this.parseInteger(config.label_spacing ?? 2);
    const labelSpacing = config.auto_label_spacing
      ? Math.max(configuredLabelSpacing, this.getResponsiveLabelSpacing(numSegments))
      : configuredLabelSpacing;
    const forecastNotAvailable = !forecast || !forecast.length;
    const icon_fill = config.icon_fill;
    const hideMinutes = !!config.hide_minutes;
    const roundTemperatures = !!config.round_temperatures;

    if (!Number.isInteger(numSegments) || numSegments < 1) {
      // REMARK: Ok, so I'm re-using a localized string here. Probably not the best, but it avoids repeating for no good reason
      return await this._showError(this.localize('errors.offset_must_be_positive_int', 'offset', 'num_segments'));
    }

    if (!Number.isInteger(offset) || offset < 0) {
      return await this._showError(this.localize('errors.offset_must_be_positive_int'));
    }

    if (!forecastNotAvailable && numSegments > (forecast.length - offset)) {
      if (pending) return this.renderPendingCard(config);
      return await this._showError(this.localize('errors.too_many_segments_requested'));
    }

    if (!Number.isInteger(configuredLabelSpacing) || configuredLabelSpacing < 1) {
      // REMARK: Ok, so I'm re-using a localized string here. Probably not the best, but it avoids repeating for no good reason
      return await this._showError(this.localize('errors.offset_must_be_positive_int', 'offset', 'label_spacing'));
    }

    if (icon_fill) {
      const isFull = config.icon_fill === 'full';
      const isSingle = config.icon_fill === 'single';
      const valueAsNumber = Number(config.icon_fill); //Undefined and non-numerical strings will be converted NaN, but null is 0
      const isPositiveInteger = Number.isInteger(valueAsNumber) && valueAsNumber > 0;
      if (!isFull && !isSingle && !isPositiveInteger) {
        return await this._showError(this.localize('errors.invalid_value_icon_fill'));
      }
    }

    let showWind = config.show_wind;
    if (typeof showWind === 'boolean') {
      showWind = showWind ? 'true' : 'false';
    }

    if (forecastNotAvailable) {
      if (pending) return this.renderPendingCard(config);
      return html`
        <ha-card
          .header=${config.name}
          @action=${this._handleAction}
          .actionHandler=${actionHandler({
        hasHold: hasAction(config.hold_action),
        hasDoubleClick: hasAction(config.double_tap_action),
      })}
          tabindex="0"
          .label=${`Hourly Weather: ${config.entity || 'No Entity Defined'}`}
        >
          <div class="card-content">
            <h3>${this.localize('errors.forecast_not_available')}</h3>
            <p>${this.localize('errors.check_entity')}</p>
          </div>
        </ha-card>`;
    }

    const conditionList = this.getConditionListFromForecast(forecast, numSegments, offset);
    const segmentConditions = this.getSegmentConditionsFromForecast(forecast, numSegments, offset);
    const temperatures = this.getTemperatures(forecast, numSegments, offset, hideMinutes, roundTemperatures);
    const wind = this.getWind(forecast, numSegments, offset, windSpeedUnit, hideMinutes);
    const precipitation = this.getPrecipitation(
      forecast,
      numSegments,
      offset,
      precipitationUnit,
      hideMinutes,
      labelSpacing,
      hasCurrentSegment && offset === 0,
    );

    const colorSettings = this.getColorSettings(config.colors);

    return html`
      <ha-card
        .header=${config.name}
        @action=${this._handleAction}
        .actionHandler=${actionHandler({
      hasHold: hasAction(config.hold_action),
      hasDoubleClick: hasAction(config.double_tap_action),
    })}
        tabindex="0"
        .label=${`Hourly Weather: ${config.entity || 'No Entity Defined'}`}
      >
        <div class="card-content">
          ${colorSettings.warnings.length ?
        this._showWarning(this.localize('errors.invalid_colors') + ' ' + colorSettings.warnings.join(', ')) : ''}
          <!-- @ts-ignore -->
          <weather-bar
            .conditions=${conditionList}
            .segment_conditions=${segmentConditions}
            .temperatures=${temperatures}
            .wind=${wind}
            .precipitation=${precipitation}
            .icons=${!!config.icons}
            .icon_map=${config.icon_map}
            .colors=${colorSettings.validColors}
            .hide_hours=${!!config.hide_hours}
            .hide_temperatures=${!!config.hide_temperatures}
            .hide_bar=${!!config.hide_bar}
            .icon_fill=${config.icon_fill}
            .show_wind=${showWind}
            .show_precipitation_amounts=${!!config.show_precipitation_amounts}
            .show_precipitation_probability=${!!config.show_precipitation_probability}
            .precipitation_on_bar=${!!config.precipitation_on_bar}
            .precipitation_amount_font_size=${config.precipitation_amount_font_size}
            .precipitation_probability_font_size=${config.precipitation_probability_font_size}
            .has_current_segment=${hasCurrentSegment && offset === 0}
            .current_label=${this.localize('card.now')}
            .current_time=${currentWeather ? this.formatTime(new Date(currentWeather.datetime), this.hass.locale) : ''}
            .show_date=${config.show_date}
            .label_spacing=${labelSpacing}
            .labels=${this.labels}></weather-bar>
        </div>
      </ha-card>
    `;
  }

  private getResponsiveLabelSpacing(numSegments: number): number {
    if (this.observedWidth <= 0 || numSegments <= 0) return 1;
    const usableWidth = Math.max(this.observedWidth - CARD_CONTENT_HORIZONTAL_PADDING_PX, 1);
    return Math.max(1, Math.ceil(numSegments * AUTO_LABEL_MIN_WIDTH_PX / usableWidth));
  }

  private renderPendingCard(config: HourlyWeatherCardConfig): TemplateResult {
    return html`
      <ha-card
        .header=${config.name}
        tabindex="0"
        .label=${`Hourly Weather: ${config.entity || 'No Entity Defined'}`}
      >
        <div class="card-content forecast-pending" aria-busy="true"></div>
      </ha-card>`;
  }

  private getConditionListFromForecast(forecast: ForecastSegment[], numSegments: number, offset: number): ConditionSpan[] {
    let lastCond: DisplayCondition = this.getDisplayCondition(forecast[offset]);
    let j = 0;
    const res: ConditionSpan[] = [[lastCond, 1]];
    for (let i = offset + 1; i < numSegments + offset; i++) {
      const cond: DisplayCondition = this.getDisplayCondition(forecast[i]);
      if (cond === lastCond) {
        res[j][1]++;
      } else {
        res.push([cond, 1]);
        j++;
        lastCond = cond;
      }
    }
    return res;
  }

  private getSegmentConditionsFromForecast(forecast: ForecastSegment[], numSegments: number, offset: number): DisplayCondition[] {
    return forecast
      .slice(offset, offset + numSegments)
      .map(segment => this.getDisplayCondition(segment));
  }

  private parseInteger(value: unknown): number {
    if (typeof value === 'number') {
      return Number.isInteger(value) ? value : Number.NaN;
    }
    if (typeof value !== 'string' || value.trim() === '') {
      return Number.NaN;
    }

    const parsed = Number(value);
    return Number.isInteger(parsed) ? parsed : Number.NaN;
  }

  private getCurrentWeatherSegment(
    state: HomeAssistant['states'][string],
    forecast: ForecastSegment[] | undefined,
  ): ForecastSegment | undefined {
    const attributes = state.attributes;
    const temperature = Number(attributes.temperature);
    if (!(state.state in ICONS) || !Number.isFinite(temperature)) {
      return undefined;
    }

    const currentTime = new Date(state.last_updated || Date.now()).getTime();
    const forecastUpToNow = forecast
      ?.filter(segment => {
        const segmentTime = new Date(segment.datetime).getTime();
        return !Number.isNaN(segmentTime) && segmentTime <= currentTime;
      }) ?? [];
    const ongoingForecast = forecastUpToNow[forecastUpToNow.length - 1];
    const currentPrecipitation = Number(attributes.precipitation);
    const currentProbability = Number(attributes.precipitation_probability);

    return {
      clouds: Number(attributes.cloud_coverage ?? attributes.clouds ?? Number.NaN),
      condition: state.state as Condition,
      datetime: state.last_updated || new Date().toISOString(),
      precipitation: Number.isFinite(currentPrecipitation)
        ? currentPrecipitation
        : Number(ongoingForecast?.precipitation ?? Number.NaN),
      precipitation_probability: Number.isFinite(currentProbability)
        ? currentProbability
        : Number(ongoingForecast?.precipitation_probability ?? Number.NaN),
      pressure: Number(attributes.pressure ?? Number.NaN),
      temperature,
      wind_bearing: attributes.wind_bearing ?? Number.NaN,
      wind_speed: Number(attributes.wind_speed ?? Number.NaN),
    };
  }

  private isAfterCurrentWeather(segment: ForecastSegment, currentWeather: ForecastSegment): boolean {
    const segmentTime = new Date(segment.datetime).getTime();
    const currentTime = new Date(currentWeather.datetime).getTime();
    if (Number.isNaN(segmentTime) || Number.isNaN(currentTime)) return true;
    return segmentTime > currentTime;
  }

  /**
   * Resolves the condition to render for a forecast segment, picking the
   * daytime or nighttime variant based on whether the sun is up *at that
   * segment's own timestamp*.
   *
   * Weather integrations pick `sunny` vs `clear-night` once, from the sun
   * position at the time the forecast is generated, and apply it to every
   * segment. So a forecast fetched at noon labels tonight's clear hours
   * `sunny`, and one fetched at midnight labels tomorrow's clear hours
   * `clear-night`. Resolving per segment fixes both directions.
   *
   * Falls back to the reported condition when the home location is unknown, so
   * behaviour is unchanged for anyone whose `hass.config` carries no
   * coordinates.
   */
  private getDisplayCondition(segment: ForecastSegment): DisplayCondition {
    const variants = DAY_NIGHT_VARIANTS[segment.condition];
    if (!variants) return segment.condition;

    const { latitude, longitude } = this.hass?.config ?? {};
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return segment.condition;

    const when = new Date(segment.datetime);
    if (Number.isNaN(when.getTime())) return segment.condition;

    const [day, night] = variants;
    return isDaytime(when, latitude, longitude) ? day : night;
  }

  private getTemperatures(forecast: ForecastSegment[], numSegments: number, offset: number, hideMinutes: boolean, roundTemperatures: boolean): SegmentTemperature[] {
    const temperatures: SegmentTemperature[] = [];
    for (let i = offset; i < numSegments + offset; i++) {
      const fs = forecast[i];
      const dt = new Date(fs.datetime)
      const temperature = roundTemperatures && !Number.isNaN(fs.temperature) ?
        (Math.round(fs.temperature) || 0) : // `|| 0` turns -0 into 0
        fs.temperature;
      temperatures.push({
        date: this.formatDateTime(dt, { day: 'numeric', month: 'short' }),
        hour: this.formatHour(dt, this.hass.locale, hideMinutes),
        temperature: formatNumber(temperature, this.hass.locale)
      })
    }
    return temperatures;
  }

  private getPrecipitation(
    forecast: ForecastSegment[],
    numSegments: number,
    offset: number,
    unit: string,
    hideMinutes: boolean,
    labelSpacing: number,
    hasCurrentSegment: boolean,
  ): SegmentPrecipitation[] {
    const precipitation: SegmentPrecipitation[] = [];

    for (let i = 0; i < numSegments; i++) {
      const fs = forecast[offset + i];

      const labelIndex = hasCurrentSegment ? i - 1 : i;
      const isCurrentSegment = hasCurrentSegment && i === 0;

      // The current segment may carry precipitation from the ongoing hourly
      // forecast interval, but it never aggregates with future intervals.
      // Forecast label spacing restarts at the first future segment.
      if (isCurrentSegment || labelIndex % labelSpacing === 0) {
        const interval = isCurrentSegment
          ? [fs]
          : forecast.slice(
            offset + i,
            Math.min(offset + i + labelSpacing, offset + numSegments),
          );

        const totalAmount = interval.reduce(
          (sum, segment) => sum + (Number(segment.precipitation) || 0),
          0,
        );

        // Probability for "rain at least once in this interval", assuming
        // independent segment probabilities.
        const probability = 100 * (
          1 - interval.reduce(
            (noneProbability, segment) =>
              noneProbability * (1 - (Number(segment.precipitation_probability) || 0) / 100),
            1,
          )
        );
        const roundedProbability = Math.round(probability);

        precipitation.push({
          hour: this.formatHour(new Date(fs.datetime), this.hass.locale, hideMinutes),
          precipitationAmount:
            totalAmount > 0
              ? `${formatNumber(totalAmount, this.hass.locale)} ${unit}`.trim()
              : '',
          precipitationProbability:
            roundedProbability > 0
              ? `${formatNumber(roundedProbability, this.hass.locale)}%`
              : '',
          precipitationProbabilityText:
            roundedProbability > 0
              ? this.localize(
                'card.chance_of_precipitation',
                '{0}',
                String(roundedProbability),
              )
              : '',
        });
      } else {
        // Keep the array aligned with temperatures/weather-bar indexes.
        precipitation.push({
          hour: this.formatHour(new Date(fs.datetime), this.hass.locale, hideMinutes),
          precipitationAmount: '',
          precipitationProbability: '',
          precipitationProbabilityText: '',
        });
      }
    }

    return precipitation;
  }

  private getWind(forecast: ForecastSegment[], numSegments: number, offset: number, speedUnit: string, hideMinutes: boolean): SegmentWind[] {
    const wind: SegmentWind[] = [];
    for (let i = offset; i < numSegments + offset; i++) {
      const fs = forecast[i];
      let speed = '-';
      let dir = '';
      if (fs.wind_speed > 0) {
        speed = `${Math.round(fs.wind_speed)} ${speedUnit}`.trim();
        dir = this.formatWindDir(fs.wind_bearing);
      }
      wind.push({
        hour: this.formatHour(new Date(fs.datetime), this.hass.locale, hideMinutes),
        windSpeed: speed,
        windSpeedRawMS: this.getWindSpeedMS(fs.wind_speed, speedUnit),
        windDirection: dir,
        windDirectionRaw: fs.wind_bearing
      })
    }
    return wind;
  }

  private formatWindDir(degreesOrBearing: number | string): string {
    if (typeof degreesOrBearing === 'string') {
      const lowerBearing = degreesOrBearing.toLowerCase();
      if (lowerBearing in DIRECTIONS) {
        return this.localize(DIRECTIONS[lowerBearing]);
      }
      return degreesOrBearing;
    }
    return this.directions[Math.floor((degreesOrBearing + 11.25) / 22.5)];
  }

  private getWindSpeedMS(speed: number, unit: string): number {
    switch (unit) {
      case 'm/s':
        return speed;
      case 'mph':
        return speed * 0.44704;
      case 'km/h':
        return speed * 0.27777777777778;
      case 'ft/s':
        return speed * 0.3048;
      case 'kt':
      case 'kn':
        return speed * 0.51444444444444;
    }
    return -1;
  }

  private formatHour(time: Date, locale: FrontendLocaleData, hideMinutes: boolean): string {
    const formatted = this.formatTime(time, locale);
    if (hideMinutes || formatted.includes('AM') || formatted.includes('PM')) {
      // Drop ':00' in 12 hour time
      return formatted.replace(':00', '');
    }
    return formatted;
  }

  private formatTime(time: Date, locale: FrontendLocaleData): string {
    let hour12 = locale.time_format === TimeFormat.am_pm;
    if (locale.time_format === TimeFormat.language || locale.time_format === TimeFormat.system) {
      const language = locale.time_format === TimeFormat.language ? locale.language : undefined;
      const sample = new Date().toLocaleString(language);
      hour12 = sample.includes('AM') || sample.includes('PM');
    }
    return this.formatDateTime(time, {
      hour: 'numeric',
      minute: '2-digit',
      hour12,
    });
  }

  private formatDateTime(time: Date, options: Intl.DateTimeFormatOptions): string {
    const locale = this.hass.locale as FrontendLocaleData & { time_zone?: 'local' | 'server' };
    return new Intl.DateTimeFormat(locale.language, {
      ...options,
      timeZone: locale.time_zone === 'server' ? this.hass.config?.time_zone : undefined,
    }).format(time);
  }

  private getColorSettings(colorConfig?: ColorConfig): ColorSettings {
    if (!colorConfig) return {
      validColors: void 0,
      warnings: []
    };

    const validColors: ColorMap = new Map();
    const warnings: string[] = [];
    Object.entries(colorConfig).forEach(([k, v]) => {
      if (this.isValidColorDefinition(k, v))
        validColors.set(k as keyof ColorConfig, HourlyWeatherCard.toColorObject(v));
      else
        warnings.push(`${k}: ${JSON.stringify(v, null, 2)}`);
    });
    return {
      validColors,
      warnings
    };
  }

  private isValidColorDefinition(key: string, color: ColorDefinition): boolean {
    if (!(key in ICONS)) {
      return false;
    }
    if (typeof color === 'string') {
      if (!HourlyWeatherCard.isValidColor(color)) return false;
    } else {
      if (!color.background && !color.foreground) return false;
      if (color.background && !HourlyWeatherCard.isValidColor(color.background)) return false;
      if (color.foreground && !HourlyWeatherCard.isValidColor(color.foreground)) return false;
    }

    return true;
  }

  private static isValidColor(color: string): boolean {
    if (!(isValidCssColor(color) ||
      HourlyWeatherCard.isValidColorVar(color))) {
      return false;
    }

    return true;
  }

  private static isValidCustomPropertyName(name: string): boolean {
    if (typeof name !== 'string') return false;
    if (!name.startsWith('--')) return false;

    const ident = name.slice(2);
    if (ident.length === 0) return false;

    // Cannot start with a digit or dash-digit
    if (/^-[0-9]/.test(ident) || /^[0-9]/.test(ident)) return false;

    // Allowed characters (ASCII-only, simple & fast)
    return /^[A-Za-z0-9_-]+$/.test(ident);
  }

  private static isValidColorVar(color: string): boolean {
    if (typeof color !== 'string') return false;

    // Trim to be forgiving about spacing
    const trimmed = color.trim();

    if (!trimmed.startsWith('var(') || !trimmed.endsWith(')')) return false;

    // Extract the inside of var(...)
    const inner = trimmed.slice(4, -1).trim();

    // Split on the first comma only (fallbacks may contain commas)
    const separator = inner.indexOf(',');
    const property = separator === -1 ? inner : inner.slice(0, separator);
    const fallback = separator === -1 ? undefined : inner.slice(separator + 1);
    const propName = property.trim();

    if (!HourlyWeatherCard.isValidCustomPropertyName(propName)) return false;

    const trimmedFallback = fallback?.trim();
    if (trimmedFallback && !HourlyWeatherCard.isValidColor(trimmedFallback)) return false;

    return true;
  }

  private static toColorObject(color: string | ColorObject): ColorObject {
    if (typeof color === 'string') {
      return {
        background: color
      };
    }
    return color;
  }

  private _handleAction(ev: ActionHandlerEvent): void {
    if (this.hass && this.config && ev.detail.action) {
      handleAction(this, this.hass, this.config, ev.detail.action);
    }
  }

  private _showWarning(warning: string): TemplateResult {
    return html` <hui-warning>${warning}</hui-warning> `;
  }

  private async _showError(error: string): Promise<TemplateResult> {
    // Without this next line, we get an error accessing `setConfig` on `errorCard`, likely due to a race condition in
    // Home Assistant's lovelace logic. This line just triggers a stack unroll before we continue rendering. That deals
    // with the race condition effectively, it seems.
    await new Promise(resolve => setTimeout(resolve, 0));
    const errorCard = document.createElement('hui-error-card');
    errorCard.setConfig({
      type: 'error',
      error,
      origConfig: this.config,
    });

    return html` ${errorCard} `;
  }

  // https://lit.dev/docs/components/styles/
  static get styles(): CSSResultGroup {
    return css`
      :host {
        /* Give ResizeObserver a block box that fills the available card width;
           non-replaced inline elements do not report a usable observed width. */
        display: block;
      }
      .forecast-pending {
        min-height: 24px;
      }
    `;
  }
}
