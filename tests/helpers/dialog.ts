// jsdom has no modal <dialog>; the browser check covers the real top layer,
// focus and Escape handling.
export function polyfillDialog() {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}
