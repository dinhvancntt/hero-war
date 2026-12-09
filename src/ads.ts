// Rewarded ads (AdMob) for the native app. In the browser there is no AdMob, so a short fake "ad" is shown instead.
import { Capacitor } from '@capacitor/core';
import { AdMob, AdmobConsentStatus, BannerAdPluginEvents, BannerAdPosition, BannerAdSize } from '@capacitor-community/admob';

/**
 * Ad unit ids. These are Google's official TEST ids: they always show test ads and are safe to use while developing.
 * Before publishing, put your own rewarded ad unit ids here, set USE_TEST_ADS = false and put your AdMob App ID in
 * android/app/src/main/AndroidManifest.xml (com.google.android.gms.ads.APPLICATION_ID). See ADS.md.
 */
const AD_UNITS = {
  android: 'ca-app-pub-3940256099942544/5224354917',
  ios: 'ca-app-pub-3940256099942544/1712485313',
};
/** Banner ad unit ids (Google's official adaptive-banner TEST ids). */
const BANNER_UNITS = {
  android: 'ca-app-pub-3940256099942544/9214589741',
  ios: 'ca-app-pub-3940256099942544/2435281174',
};
const USE_TEST_ADS = true;

const native = Capacitor.isNativePlatform();
let ready: Promise<boolean> | null = null;
let loaded = false;
let loading: Promise<boolean> | null = null;

async function init(): Promise<boolean> {
  if (!native) return true;
  try {
    await AdMob.initialize({ initializeForTesting: USE_TEST_ADS });
    // GDPR / UMP consent (shows a form only where the law requires it).
    const info = await AdMob.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) await AdMob.showConsentForm();
    return true;
  } catch (e) {
    console.warn('AdMob init failed', e);
    return false;
  }
}

function preload(): Promise<boolean> {
  if (!native) return Promise.resolve(true);
  if (loaded) return Promise.resolve(true);
  if (loading) return loading;
  const adId = Capacitor.getPlatform() === 'ios' ? AD_UNITS.ios : AD_UNITS.android;
  loading = AdMob.prepareRewardVideoAd({ adId, isTesting: USE_TEST_ADS })
    .then(() => { loaded = true; return true; })
    .catch((e) => { console.warn('Rewarded ad failed to load', e); return false; })
    .finally(() => { loading = null; });
  return loading;
}

/** Call once at startup: initializes AdMob and preloads the first rewarded ad. */
export function initAds() {
  ready ??= init();
  void ready.then((ok) => { if (ok) { void preload(); void showBanner(); } });
}

/** Tell the page how tall the banner is so the game view and buttons sit above it instead of under it. */
function setBannerHeight(px: number) {
  document.documentElement.style.setProperty('--ad-h', `${Math.round(px)}px`);
  window.dispatchEvent(new Event('resize'));
}

/** Banner at the bottom of the screen while playing. In the browser a grey placeholder bar stands in for it. */
async function showBanner() {
  if (!native) {
    const el = document.createElement('div');
    el.id = 'fake-banner';
    el.textContent = 'Banner ad (test)';
    document.body.appendChild(el);
    setBannerHeight(50);
    return;
  }
  try {
    await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => setBannerHeight(size.height));
    await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, () => setBannerHeight(0));
    await AdMob.showBanner({
      adId: Capacitor.getPlatform() === 'ios' ? BANNER_UNITS.ios : BANNER_UNITS.android,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: USE_TEST_ADS,
    });
  } catch (e) {
    console.warn('Banner failed', e);
    setBannerHeight(0);
  }
}

/** Browser stand-in for an ad so the flow can be tested without a phone. */
function fakeAd(): Promise<boolean> {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.id = 'fake-ad';
    el.innerHTML = '<div>📺 Ad (test)</div><small>3</small>';
    document.body.appendChild(el);
    let n = 3;
    const t = setInterval(() => {
      n--;
      el.querySelector('small')!.textContent = String(n);
      if (n <= 0) { clearInterval(t); el.remove(); resolve(true); }
    }, 700);
  });
}

/** Show a rewarded ad. Resolves true only if the player watched it to the end and earned the reward. */
export async function showRewarded(): Promise<boolean> {
  if (!native) return fakeAd();
  if (!(await (ready ??= init()))) return false;
  if (!(await preload())) return false;
  loaded = false;
  try {
    const reward = await AdMob.showRewardVideoAd();
    return !!reward;
  } catch (e) {
    console.warn('Rewarded ad failed to show', e);
    return false;
  } finally {
    void preload(); // get the next one ready
  }
}
