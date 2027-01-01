// Init
initTheme();
updateLockUI();
updateSaveProgressUI();
const authedAtBoot = initAuth();
renderAll({ skipCloud: true });
if (authedAtBoot && isSpvUser()) {
  aktifkanTab(loadTabAktif());
  cekPengingatRefresh(false);
}
initCloudSync();
