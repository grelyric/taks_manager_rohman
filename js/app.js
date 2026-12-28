// Init
initTheme();
updateLockUI();
updateSaveProgressUI();
renderAll({ skipCloud: true });
if (initAuth() && isSpvUser()) {
  aktifkanTab(loadTabAktif());
  cekPengingatRefresh(false);
}
initCloudSync();
