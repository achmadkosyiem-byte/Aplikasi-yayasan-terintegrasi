export function triggerPrintWithFeedback(): Promise<boolean> {
  return new Promise((resolve) => {
    let didPrint = false;
    const onBeforePrint = () => {
      didPrint = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    try {
      window.print();
    } catch {
      window.removeEventListener('beforeprint', onBeforePrint);
      resolve(false);
      return;
    }

    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      resolve(didPrint);
    }, 350);
  });
}
