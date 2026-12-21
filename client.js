/**
 * Session trash — Client half.
 *
 * The sidebar session menu opens a confirmation dialog, then asks the Host
 * over Connection RPC to move the session into the local trash. Success
 * offers an Undo action (restore). A Trash entry at the sidebar foot opens a
 * panel of deleted sessions with one-click restore. Styles are component-local
 * and use host theme tokens only.
 */
window.__ModuleLoader__.load({
  id: '@local/session-trash',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const NS = 'session-trash';

    const zh = {
      'menu.delete': '删除会话…',
      'menu.delete.hint': '把会话移入回收站，之后可以恢复。',
      'dialog.title': '删除会话',
      'dialog.desc': '把「{title}」移入回收站？',
      'dialog.body': '它会从侧栏消失，但会话日志会保存在本机回收站里。之后可以在侧栏底部的「回收站」里点「恢复」，或在提示里点「撤销」。',
      'dialog.untitled': '未命名会话',
      'dialog.cancel': '取消',
      'dialog.confirm': '移入回收站',
      'dialog.close': '关闭',
      'dialog.working': '正在移入回收站…',
      'dialog.failed': '移入回收站失败，请重试。',
      'toast.deleted': '已把会话移入回收站。',
      'toast.undo': '撤销',
      'toast.undoFailed': '撤销失败，请重试。',
      'toast.restored': '已恢复会话。',
      'footer.label': '回收站',
      'footer.open': '打开回收站',
      'footer.countAria': '回收站，{count} 个已删除的会话',
      'bin.title': '回收站',
      'bin.description': '删除的会话会先放在这里；点「恢复」就会回到侧栏原来的位置。',
      'bin.loading': '正在读取回收站…',
      'bin.empty': '回收站是空的。',
      'bin.loadFailed': '读取回收站失败，请重试。',
      'bin.retry': '重试',
      'bin.refresh': '刷新',
      'bin.close': '关闭',
      'bin.deletedAt': '删除于 {when}',
      'bin.restore': '恢复',
      'bin.restoring': '正在恢复…',
      'bin.restoreFailed': '恢复失败，请重试。',
      'bin.restoreAria': '恢复会话「{title}」',
      'bin.restoringAria': '正在恢复会话「{title}」…',
      'bin.restoringStatus': '正在恢复会话「{title}」…',
      'bin.deletedUnknown': '删除时间未知',
      'bin.purge': '彻底删除',
      'bin.purgeAria': '彻底删除会话「{title}」',
      'bin.purgeWarning': '彻底删除后无法恢复。',
      'bin.purgeConfirmAction': '确认彻底删除',
      'bin.purgeConfirmAria': '确认彻底删除会话「{title}」',
      'bin.purging': '正在彻底删除…',
      'bin.purgingAria': '正在彻底删除会话「{title}」…',
      'bin.purgingStatus': '正在彻底删除会话「{title}」…',
      'bin.purgeFailed': '彻底删除失败，请重试。',
      'bin.cancel': '取消',
      'toast.purged': '已彻底删除会话。',
      'bin.listLabel': '回收站里的会话',
    };
    const en = {
      'menu.delete': 'Delete session…',
      'menu.delete.hint': 'Move the session to the trash; you can restore it afterwards.',
      'dialog.title': 'Delete session',
      'dialog.desc': 'Move “{title}” to the trash?',
      'dialog.body': 'It will disappear from the sidebar, but the session log stays in the local trash. You can restore it from Trash at the bottom of the sidebar, or use Undo in the notice.',
      'dialog.untitled': 'Untitled session',
      'dialog.cancel': 'Cancel',
      'dialog.confirm': 'Move to trash',
      'dialog.close': 'Close',
      'dialog.working': 'Moving to trash…',
      'dialog.failed': 'Could not move the session to the trash. Please try again.',
      'toast.deleted': 'Session moved to the trash.',
      'toast.undo': 'Undo',
      'toast.undoFailed': 'Could not undo. Please try again.',
      'toast.restored': 'Session restored.',
      'footer.label': 'Trash',
      'footer.open': 'Open trash',
      'footer.countAria': 'Trash, {count} deleted sessions',
      'bin.title': 'Trash',
      'bin.description': 'Deleted sessions stay here until you restore them. Restore puts a session back in its old place in the sidebar.',
      'bin.loading': 'Reading the trash…',
      'bin.empty': 'The trash is empty.',
      'bin.loadFailed': 'Could not read the trash. Please try again.',
      'bin.retry': 'Try again',
      'bin.refresh': 'Refresh',
      'bin.close': 'Close',
      'bin.deletedAt': 'Deleted {when}',
      'bin.restore': 'Restore',
      'bin.restoring': 'Restoring…',
      'bin.restoreFailed': 'Could not restore the session. Please try again.',
      'bin.restoreAria': 'Restore session “{title}”',
      'bin.restoringAria': 'Restoring session “{title}”…',
      'bin.restoringStatus': 'Restoring session “{title}”…',
      'bin.deletedUnknown': 'Deletion time unknown',
      'bin.purge': 'Delete forever',
      'bin.purgeAria': 'Permanently delete session “{title}”',
      'bin.purgeWarning': 'This permanently deletes the session and cannot be undone.',
      'bin.purgeConfirmAction': 'Delete forever',
      'bin.purgeConfirmAria': 'Confirm permanent deletion of session “{title}”',
      'bin.purging': 'Deleting forever…',
      'bin.purgingAria': 'Deleting session “{title}” forever…',
      'bin.purgingStatus': 'Deleting session “{title}” forever…',
      'bin.purgeFailed': 'Could not delete the session permanently. Please try again.',
      'bin.cancel': 'Cancel',
      'toast.purged': 'Session permanently deleted.',
      'bin.listLabel': 'Deleted sessions',
    };

    const css = [
      /* Sidebar menu row (legacy session menu slot). */
      '.dsh-session-trash-item {',
      '  display: flex; align-items: center; gap: 6px; width: 100%; min-height: 34px;',
      '  padding: 6px 8px; border: none; border-radius: var(--dsw-radius-md);',
      '  background: transparent; cursor: pointer; font-size: 13px; line-height: 20px;',
      '  color: var(--dsw-alias-state-error-primary); text-align: left;',
      '}',
      '@media (hover: hover) {',
      '  .dsh-session-trash-item:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-danger); }',
      '}',
      '.dsh-session-trash-item:focus-visible:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover-danger); outline: none; }',
      '.dsh-session-trash-item:disabled { opacity: 0.4; cursor: not-allowed; }',
      '.dsh-session-trash-icon { display: inline-flex; flex: none; width: 14px; height: 14px; align-items: center; justify-content: center; }',
      '.dsh-session-trash-icon svg { width: 14px; height: 14px; }',
      '.dsh-session-trash-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      /* Confirmation dialog (layout copied from the host Modal primitive). */
      '.dsh-session-trash-root { pointer-events: auto; position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: max(24px, var(--dsh-frame-overlay-top, 24px)) 24px; }',
      '.dsh-session-trash-mask { position: absolute; inset: 0; background: var(--dsw-alias-bg-mask-1); backdrop-filter: var(--dsw-mask-blur); }',
      '.dsh-session-trash-dialog { box-sizing: border-box; position: relative; z-index: 1; display: flex; flex-direction: column; gap: 20px; width: min(380px, 100%); padding: 0 0 24px; overflow: hidden; border: 0; border-radius: var(--dsw-radius-panel); background: var(--dsw-alias-bg-layer-2); box-shadow: var(--dsw-elevation-prominent); }',
      '.dsh-session-trash-dialog:focus { outline: none; }',
      '.dsh-session-trash-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 22px 24px 12px; }',
      '.dsh-session-trash-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 500; color: var(--dsw-alias-label-primary); }',
      '.dsh-session-trash-close { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: none; border-radius: var(--dsw-radius-sm); background: transparent; cursor: pointer; color: var(--dsw-alias-label-secondary); }',
      '@media (hover: hover) { .dsh-session-trash-close:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }',
      '.dsh-session-trash-close:disabled { opacity: 0.4; cursor: not-allowed; }',
      '.dsh-session-trash-description { margin: 0; padding: 0 24px; font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }',
      '.dsh-session-trash-body { margin: 0; padding: 0 24px; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }',
      '.dsh-session-trash-error { margin: 0; padding: 0 24px; font-size: 13px; line-height: 20px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; }',
      '.dsh-session-trash-working { margin: 0; padding: 0 24px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }',
      '.dsh-session-trash-footer { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 0 24px; }',
      '.dsh-session-trash-button { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 36px; padding: 0 14px; border: none; border-radius: var(--dsw-radius-md); background: transparent; cursor: pointer; font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-primary); }',
      '.dsh-session-trash-button:disabled { cursor: not-allowed; opacity: 0.4; }',
      '.dsh-session-trash-outline { border: 0.5px solid transparent; box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsh-button-outline-color, var(--dsw-alias-border-l3)); }',
      '@media (hover: hover) { .dsh-session-trash-outline:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); } }',
      '.dsh-session-trash-danger:not(:disabled) { color: var(--dsw-alias-state-error-primary); }',
      /* Sidebar-foot 回收站 action. */
      '.dsh-session-trash-sidefoot { position: relative; flex: none; display: flex; align-items: center; width: 100%; height: 42px; margin: 8px 0 0; }',
      '.dsh-session-trash-sidefoot.rail { width: 36px; height: 36px; margin: 0; justify-content: center; }',
      '.dsh-session-trash-sidefoot-button { display: inline-flex; align-items: center; gap: 8px; width: calc(100% + 4px); height: 42px; margin: 0 -2px; padding: 0 10px 0 8px; border: none; border-radius: 12px; background: transparent; color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 14px; line-height: 22px; cursor: pointer; overflow: hidden; }',
      '@media (hover: hover) { .dsh-session-trash-sidefoot-button:hover { background: var(--dsw-alias-interactive-bg-hover); } }',
      '.dsh-session-trash-sidefoot.rail .dsh-session-trash-sidefoot-button { justify-content: center; gap: 0; width: 36px; height: 36px; padding: 0; border-radius: 50%; }',
      '.dsh-session-trash-sidefoot-icon { display: inline-flex; flex: none; width: 16px; height: 16px; align-items: center; justify-content: center; }',
      '.dsh-session-trash-sidefoot-icon svg { width: 16px; height: 16px; }',
      '.dsh-session-trash-sidefoot-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.dsh-session-trash-sidefoot-count { flex: none; margin-left: auto; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 16px; font-variant-numeric: tabular-nums; }',
      /* The recycle-bin dialog (same shell as the confirmation dialog). */
      '.dsh-session-trash-dialog-bin { width: min(520px, 100%); }',
      '.dsh-session-trash-bin-body { min-height: 0; max-height: min(45vh, 360px); padding: 0 24px; overflow: auto; }',
      '.dsh-session-trash-bin-state { margin: 0; font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-secondary); }',
      '.dsh-session-trash-bin-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }',
      '.dsh-session-trash-bin-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 0.5px solid var(--dsw-alias-border-l3); }',
      '.dsh-session-trash-bin-row:first-child { border-top: none; padding-top: 0; }',
      '.dsh-session-trash-bin-row:last-child { padding-bottom: 0; }',
      '.dsh-session-trash-bin-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }',
      '.dsh-session-trash-bin-title { font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }',
      '.dsh-session-trash-bin-meta { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }',
      '.dsh-session-trash-bin-retry { display: flex; margin-top: 8px; }',
      '.dsh-session-trash-bin-actions { flex: none; display: flex; align-items: center; gap: 6px; }',
      '.dsh-session-trash-bin-warning { margin-top: 2px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); }',
      '.dsh-session-trash-button-small { height: 28px; padding: 0 10px; font-size: 12px; line-height: 18px; border-radius: var(--dsw-radius-sm); }',
      '.dsh-session-trash-error-inline { padding: 0; margin: 0; }',
    ].join('\n');

    function TrashGlyph() {
      return h('svg', { viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('g', { stroke: 'currentColor', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round' },
          h('path', { d: 'M8 11h20' }),
          h('path', { d: 'M14.5 11V9a2.5 2.5 0 0 1 2.5-2.5h2A2.5 2.5 0 0 1 21.5 9v2' }),
          h('path', { d: 'M10.2 11l1.2 14.3a3 3 0 0 0 3 2.7h7.2a3 3 0 0 0 3-2.7L25.8 11' }),
          h('path', { d: 'M15.2 16.2v7.2M20.8 16.2v7.2' })));
    }

    function CloseGlyph() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 14 14', fill: 'none', 'aria-hidden': 'true' },
        h('path', { d: 'M3 3l8 8M11 3l-8 8', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }));
    }

    /** Best display title for a trash entry; the Host stores it from session metadata. */
    function entryTitle(entry, t) {
      return typeof entry?.title === 'string' && entry.title.trim() !== '' ? entry.title : t('dialog.untitled');
    }

    function formatDeletedAt(value) {
      if (typeof value !== 'string' || value === '') return '';
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
    }

    /** Minimal synchronous store shared by the menu item, overlays, and the trash panel. */
    function createStore(initial) {
      let value = initial;
      const listeners = new Set();
      return {
        get: () => value,
        set: (next) => {
          if (Object.is(next, value)) return;
          value = next;
          for (const listener of [...listeners]) listener();
        },
        subscribe: (listener) => {
          listeners.add(listener);
          return () => { listeners.delete(listener); };
        },
      };
    }

    return {
      inject: ['slots', 'locale', 'contextMenus', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'session-trash: dictionaries');
        const t = ctx.locale.bind(NS);
        const requestStore = createStore(null);
        const binStore = createStore({ open: false, returnFocus: null, tick: 0 });
        const bumpBin = () => binStore.set({ ...binStore.get(), tick: binStore.get().tick + 1 });

        function DeleteSessionItem({ sessionId, displayTitle, useMenuOpenState }) {
          const [, setMenuOpen] = useMenuOpenState();
          return h(React.Fragment, null,
            h('style', null, css),
            h('button', {
              type: 'button',
              role: 'menuitem',
              className: 'dsh-session-trash-item',
              title: t('menu.delete.hint'),
              onClick: () => {
                // The host marks the menu's active trigger with aria-expanded="true".
                // Remember it before closing: it is the right place to return focus to.
                const opener = document.querySelector('[data-context-menu-trigger][aria-expanded="true"]');
                const row = opener?.closest('[data-row-key^="session:"]');
                setMenuOpen(false);
                // Let the menu finish its exit before opening the dialog.
                setTimeout(() => {
                  requestStore.set({
                    sessionId,
                    displayTitle: displayTitle ?? '',
                    // The row is the focusable tree item (the trigger button is hover-only).
                    returnFocus: row instanceof HTMLElement ? row : (opener instanceof HTMLElement ? opener : null),
                  });
                }, 150);
              },
            },
            h('span', { className: 'dsh-session-trash-icon' }, h(TrashGlyph)),
            h('span', { className: 'dsh-session-trash-label' }, t('menu.delete'))));
        }

        function ConfirmDialog({ request }) {
          const [busy, setBusy] = React.useState(false);
          const [error, setError] = React.useState(null);
          const busyRef = React.useRef(false);
          const dialogRef = React.useRef(null);
          const cancelRef = React.useRef(null);
          const confirmRef = React.useRef(null);
          const succeededRef = React.useRef(false);

          React.useEffect(() => {
            const previous = request.returnFocus instanceof HTMLElement && request.returnFocus.isConnected
              ? request.returnFocus
              : document.activeElement;
            cancelRef.current?.focus();
            const onKeyDown = (event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                if (!busyRef.current) requestStore.set(null);
                return;
              }
              if (event.key !== 'Tab') return;
              const root = dialogRef.current;
              if (root === null) return;
              const focusable = [...root.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')];
              if (focusable.length === 0) { event.preventDefault(); root.focus(); return; }
              const first = focusable[0];
              const last = focusable[focusable.length - 1];
              const active = document.activeElement;
              if (event.shiftKey && (active === first || !root.contains(active))) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && (active === last || !root.contains(active))) {
                event.preventDefault();
                first.focus();
              }
            };
            document.addEventListener('keydown', onKeyDown, true);
            return () => {
              document.removeEventListener('keydown', onKeyDown, true);
              if (succeededRef.current) {
                // The deleted row is going away. Hand keyboard focus to another
                // visible session row (its treeitem element is focusable) when one exists.
                setTimeout(() => {
                  try {
                    const rows = [...document.querySelectorAll('[data-row-key^="session:"]')];
                    const next = rows.find((row) => row.getAttribute('data-row-key') !== `session:${request.sessionId}`);
                    if (next instanceof HTMLElement) next.focus();
                  } catch {
                    /* best-effort focus fallback */
                  }
                }, 50);
              } else if (previous instanceof HTMLElement && previous.isConnected) {
                previous.focus();
              }
            };
          }, []);

          React.useEffect(() => {
            if (!busy && error !== null) confirmRef.current?.focus();
          }, [busy, error]);

          const titleText = request.displayTitle !== '' ? request.displayTitle : t('dialog.untitled');

          const confirm = () => {
            if (busyRef.current) return;
            busyRef.current = true;
            setBusy(true);
            setError(null);
            void (async () => {
              try {
                const result = await ctx.connection.rpc.call('/session-trash', 'delete', { sessionId: request.sessionId });
                if (result.ok !== true) {
                  setError(result.error?.message ?? t('dialog.failed'));
                  return;
                }
                succeededRef.current = true;
                requestStore.set(null);
                bumpBin();
                ctx.contextMenus.notify(t('toast.deleted'), true, {
                  label: t('toast.undo'),
                  run: async () => {
                    const undone = await ctx.connection.rpc.call('/session-trash', 'restore', { sessionId: request.sessionId });
                    if (undone.ok !== true) throw new Error(undone.error?.message ?? t('toast.undoFailed'));
                    bumpBin();
                    ctx.contextMenus.notify(t('toast.restored'), true);
                  },
                  failureLabel: t('toast.undoFailed'),
                });
              } catch (failure) {
                console.warn('[session-trash] delete failed:', failure);
                setError(t('dialog.failed'));
              } finally {
                busyRef.current = false;
                setBusy(false);
              }
            })();
          };

          return h('div', { className: 'dsh-session-trash-root' },
            h('div', {
              className: 'dsh-session-trash-mask',
              'aria-hidden': 'true',
              onClick: (event) => {
                if (event.target === event.currentTarget && !busyRef.current) requestStore.set(null);
              },
            }),
            h('div', {
              ref: dialogRef,
              className: 'dsh-session-trash-dialog',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-labelledby': 'dsh-session-trash-title',
              'aria-describedby': 'dsh-session-trash-description dsh-session-trash-body',
              tabIndex: -1,
            },
            h('div', { className: 'dsh-session-trash-header' },
              h('h2', { id: 'dsh-session-trash-title', className: 'dsh-session-trash-title' }, t('dialog.title')),
              h('button', {
                type: 'button',
                className: 'dsh-session-trash-close',
                'aria-label': t('dialog.close'),
                disabled: busy,
                onClick: () => requestStore.set(null),
              }, h(CloseGlyph))),
            h('p', { id: 'dsh-session-trash-description', className: 'dsh-session-trash-description' }, t('dialog.desc', { title: titleText })),
            h('p', { id: 'dsh-session-trash-body', className: 'dsh-session-trash-body' }, t('dialog.body')),
            error !== null && h('p', { className: 'dsh-session-trash-error', role: 'alert' }, error),
            busy && h('p', { className: 'dsh-session-trash-working', role: 'status' }, t('dialog.working')),
            h('div', { className: 'dsh-session-trash-footer' },
              h('button', {
                ref: cancelRef,
                type: 'button',
                className: 'dsh-session-trash-button dsh-session-trash-outline',
                disabled: busy,
                onClick: () => requestStore.set(null),
              }, t('dialog.cancel')),
              h('button', {
                ref: confirmRef,
                type: 'button',
                className: 'dsh-session-trash-button dsh-session-trash-outline dsh-session-trash-danger',
                disabled: busy,
                onClick: confirm,
              }, t('dialog.confirm')))));
        }

        function TrashOverlay() {
          const request = React.useSyncExternalStore(requestStore.subscribe, requestStore.get, requestStore.get);
          if (request === null) return null;
          return h(React.Fragment, null,
            h('style', null, css),
            h(ConfirmDialog, { key: request.sessionId, request }));
        }

        /** Sidebar-foot entry that opens the recycle-bin dialog. */
        function TrashFooterButton({ wide }) {
          const bin = React.useSyncExternalStore(binStore.subscribe, binStore.get, binStore.get);
          const [count, setCount] = React.useState(null);

          React.useEffect(() => {
            let disposed = false;
            void (async () => {
              try {
                const result = await ctx.connection.rpc.call('/session-trash', 'list', {});
                if (disposed || result.ok !== true) return;
                const list = Array.isArray(result.value?.entries) ? result.value.entries : [];
                setCount(list.length);
              } catch {
                /* The count is only a hint; ignore failures here. */
              }
            })();
            return () => { disposed = true; };
          }, [bin.open, bin.tick]);

          const accessibleName = typeof count === 'number' && count > 0
            ? t('footer.countAria', { count })
            : t('footer.label');
          return h(React.Fragment, null,
            h('style', null, css),
            h('div', { className: 'dsh-session-trash-sidefoot' + (wide ? '' : ' rail') },
              h('button', {
                type: 'button',
                className: 'dsh-session-trash-sidefoot-button',
                'aria-label': accessibleName,
                'aria-haspopup': 'dialog',
                'aria-expanded': bin.open,
                title: wide ? undefined : t('footer.open'),
                onClick: (event) => {
                  binStore.set({ ...binStore.get(), open: true, returnFocus: event.currentTarget });
                },
              },
              h('span', { className: 'dsh-session-trash-sidefoot-icon', 'aria-hidden': 'true' }, h(TrashGlyph)),
              wide && h('span', { className: 'dsh-session-trash-sidefoot-label', 'aria-hidden': 'true' }, t('footer.label')),
              wide && count !== null && count > 0 && h('span', { className: 'dsh-session-trash-sidefoot-count', 'aria-hidden': 'true' }, String(count)))));
        }

        /** Modal list of deleted sessions with one-click restore. */
        function TrashBinDialog({ returnFocus }) {
          const [loading, setLoading] = React.useState(true);
          const [entries, setEntries] = React.useState(null);
          const [loadError, setLoadError] = React.useState(null);
          const [restoringId, setRestoringId] = React.useState(null);
          const [restoreError, setRestoreError] = React.useState(null);
          const [pendingPurge, setPendingPurge] = React.useState(null);
          const [purgingId, setPurgingId] = React.useState(null);
          const dialogRef = React.useRef(null);
          const restoringRef = React.useRef(null);
          restoringRef.current = restoringId;
          const purgingRef = React.useRef(null);
          purgingRef.current = purgingId;

          const close = () => {
            if (restoringRef.current !== null || purgingRef.current !== null) return;
            binStore.set({ ...binStore.get(), open: false, returnFocus: null });
          };

          const load = async () => {
            setLoading(true);
            setLoadError(null);
            setPendingPurge(null);
            try {
              const result = await ctx.connection.rpc.call('/session-trash', 'list', {});
              if (result.ok !== true) {
                setLoadError(result.error?.message ?? t('bin.loadFailed'));
                setEntries([]);
                return;
              }
              setEntries(Array.isArray(result.value?.entries) ? result.value.entries : []);
            } catch (error) {
              console.warn('[session-trash] list failed:', error);
              setLoadError(t('bin.loadFailed'));
              setEntries([]);
            } finally {
              setLoading(false);
            }
          };

          React.useEffect(() => { void load(); }, []);

          React.useEffect(() => {
            const previous = returnFocus instanceof HTMLElement && returnFocus.isConnected
              ? returnFocus
              : document.activeElement;
            dialogRef.current?.focus();
            const onKeyDown = (event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                if (restoringRef.current === null && purgingRef.current === null) binStore.set({ ...binStore.get(), open: false, returnFocus: null });
                return;
              }
              if (event.key !== 'Tab') return;
              const root = dialogRef.current;
              if (root === null) return;
              const focusable = [...root.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')];
              if (focusable.length === 0) { event.preventDefault(); root.focus(); return; }
              const first = focusable[0];
              const last = focusable[focusable.length - 1];
              const active = document.activeElement;
              if (event.shiftKey && (active === first || !root.contains(active))) {
                event.preventDefault();
                last.focus();
              } else if (!event.shiftKey && (active === last || !root.contains(active))) {
                event.preventDefault();
                first.focus();
              }
            };
            document.addEventListener('keydown', onKeyDown, true);
            return () => {
              document.removeEventListener('keydown', onKeyDown, true);
              if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
            };
          }, []);

          const errorRef = React.useRef(null);
          React.useEffect(() => {
            if (restoreError !== null && restoringId === null && purgingId === null) errorRef.current?.focus();
          }, [restoreError, restoringId, purgingId]);

          const purgeConfirmRef = React.useRef(null);
          React.useEffect(() => {
            if (pendingPurge !== null && purgingId === null && restoreError === null) purgeConfirmRef.current?.focus();
          }, [pendingPurge, purgingId, restoreError]);

          const restoreEntry = async (entry) => {
            if (restoringRef.current !== null || purgingRef.current !== null) return;
            const sessionId = entry.sessionId;
            const entryId = entry.entryId;
            const restoreKey = entryId ?? sessionId;
            restoringRef.current = sessionId;
            setRestoringId(restoreKey);
            setRestoreError(null);
            try {
              const result = await ctx.connection.rpc.call('/session-trash', 'restore', entryId === undefined ? { sessionId } : { sessionId, entryId });
              if (result.ok !== true) {
                setRestoreError(result.error?.message ?? t('bin.restoreFailed'));
                return;
              }
              setEntries((current) => (current ?? []).filter((item) => (item.entryId ?? item.sessionId) !== restoreKey));
              const warnings = Array.isArray(result.value?.warnings) ? result.value.warnings : [];
              if (warnings.length > 0) setRestoreError(warnings.join(' '));
              bumpBin();
              ctx.contextMenus.notify(t('toast.restored'), true);
              dialogRef.current?.focus();
            } catch (error) {
              console.warn('[session-trash] restore failed:', error);
              setRestoreError(t('bin.restoreFailed'));
            } finally {
              restoringRef.current = null;
              setRestoringId(null);
            }
          };

          const purgeEntry = async (entry) => {
            if (restoringRef.current !== null || purgingRef.current !== null) return;
            const sessionId = entry.sessionId;
            const entryId = entry.entryId;
            const purgeKey = entryId ?? sessionId;
            purgingRef.current = purgeKey;
            setPurgingId(purgeKey);
            setRestoreError(null);
            try {
              const result = await ctx.connection.rpc.call('/session-trash', 'purge', entryId === undefined ? { sessionId } : { sessionId, entryId });
              if (result.ok !== true) {
                setRestoreError(result.error?.message ?? t('bin.purgeFailed'));
                return;
              }
              setEntries((current) => (current ?? []).filter((item) => (item.entryId ?? item.sessionId) !== purgeKey));
              setPendingPurge(null);
              const warnings = Array.isArray(result.value?.warnings) ? result.value.warnings : [];
              if (warnings.length > 0) setRestoreError(warnings.join(' '));
              bumpBin();
              ctx.contextMenus.notify(t('toast.purged'), true);
              dialogRef.current?.focus();
            } catch (error) {
              console.warn('[session-trash] purge failed:', error);
              setRestoreError(t('bin.purgeFailed'));
            } finally {
              purgingRef.current = null;
              setPurgingId(null);
            }
          };

          const list = entries ?? [];
          const restoringEntry = restoringId === null
            ? null
            : list.find((item) => (item.entryId ?? item.sessionId) === restoringId) ?? null;
          const restoringTitle = restoringEntry === null ? '' : entryTitle(restoringEntry, t);
          const purgingEntry = purgingId === null
            ? null
            : list.find((item) => (item.entryId ?? item.sessionId) === purgingId) ?? null;
          const purgingTitle = purgingEntry === null ? '' : entryTitle(purgingEntry, t);
          const busyAction = restoringId !== null || purgingId !== null;
          return h('div', { className: 'dsh-session-trash-root' },
            h('div', {
              className: 'dsh-session-trash-mask',
              'aria-hidden': 'true',
              onClick: (event) => { if (event.target === event.currentTarget) close(); },
            }),
            h('div', {
              ref: dialogRef,
              className: 'dsh-session-trash-dialog dsh-session-trash-dialog-bin',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-labelledby': 'dsh-session-trash-bin-title',
              'aria-describedby': 'dsh-session-trash-bin-desc',
              'aria-busy': loading || busyAction,
              tabIndex: -1,
            },
            h('div', { className: 'dsh-session-trash-header' },
              h('h2', { id: 'dsh-session-trash-bin-title', className: 'dsh-session-trash-title' }, t('bin.title')),
              h('button', {
                type: 'button',
                className: 'dsh-session-trash-close',
                'aria-label': t('dialog.close'),
                disabled: busyAction,
                onClick: close,
              }, h(CloseGlyph))),
            h('p', { id: 'dsh-session-trash-bin-desc', className: 'dsh-session-trash-description' }, t('bin.description')),
            h('div', { className: 'dsh-session-trash-bin-body' },
              loading
                ? h('p', { className: 'dsh-session-trash-bin-state', role: 'status' }, t('bin.loading'))
                : loadError !== null
                  ? h(React.Fragment, null,
                    h('p', { className: 'dsh-session-trash-error dsh-session-trash-error-inline', role: 'alert' }, loadError),
                    h('div', { className: 'dsh-session-trash-bin-retry' },
                      h('button', {
                        type: 'button',
                        className: 'dsh-session-trash-button dsh-session-trash-outline dsh-session-trash-button-small',
                        onClick: () => { void load(); },
                      }, t('bin.retry'))))
                  : list.length === 0
                    ? h('p', { className: 'dsh-session-trash-bin-state' }, t('bin.empty'))
                    : h('ul', { className: 'dsh-session-trash-bin-list', 'aria-label': t('bin.listLabel') },
                      list.map((entry) => {
                        const title = entryTitle(entry, t);
                        const entryKey = entry.entryId ?? entry.sessionId;
                        const isRestoring = restoringId === entryKey;
                        const isPurging = purgingId === entryKey;
                        const isPendingPurge = pendingPurge === entryKey;
                        const deletedWhen = formatDeletedAt(entry.deletedAt);
                        const actions = isPendingPurge
                          ? [
                            h('button', {
                              key: 'cancel',
                              type: 'button',
                              className: 'dsh-session-trash-button dsh-session-trash-outline dsh-session-trash-button-small',
                              disabled: purgingId !== null,
                              onClick: (event) => {
                                const row = event.currentTarget.closest('.dsh-session-trash-bin-row');
                                setPendingPurge(null);
                                setRestoreError(null);
                                setTimeout(() => {
                                  const trigger = row?.querySelector('.dsh-session-trash-bin-actions button:last-child');
                                  if (trigger instanceof HTMLElement) trigger.focus();
                                }, 0);
                              },
                            }, t('bin.cancel')),
                            h('button', {
                              key: 'confirm',
                              ref: purgeConfirmRef,
                              type: 'button',
                              className: 'dsh-session-trash-button dsh-session-trash-outline dsh-session-trash-button-small dsh-session-trash-danger',
                              disabled: purgingId !== null,
                              'aria-label': isPurging ? t('bin.purgingAria', { title }) : t('bin.purgeConfirmAria', { title }),
                              onClick: () => { void purgeEntry(entry); },
                            }, isPurging ? t('bin.purging') : t('bin.purgeConfirmAction')),
                          ]
                          : [
                            h('button', {
                              key: 'restore',
                              type: 'button',
                              className: 'dsh-session-trash-button dsh-session-trash-outline dsh-session-trash-button-small dsh-session-trash-bin-restore',
                              disabled: busyAction || pendingPurge !== null,
                              'aria-label': isRestoring ? t('bin.restoringAria', { title }) : t('bin.restoreAria', { title }),
                              onClick: () => { void restoreEntry(entry); },
                            }, isRestoring ? t('bin.restoring') : t('bin.restore')),
                            h('button', {
                              key: 'purge',
                              type: 'button',
                              className: 'dsh-session-trash-button dsh-session-trash-outline dsh-session-trash-button-small dsh-session-trash-danger',
                              disabled: busyAction || pendingPurge !== null,
                              'aria-label': t('bin.purgeAria', { title }),
                              onClick: () => { setRestoreError(null); setPendingPurge(entryKey); },
                            }, t('bin.purge')),
                          ];
                        return h('li', { key: entryKey, className: 'dsh-session-trash-bin-row' },
                          h('div', { className: 'dsh-session-trash-bin-main' },
                            h('div', { className: 'dsh-session-trash-bin-title', title: entry.sessionId }, title),
                            h('div', { className: 'dsh-session-trash-bin-meta' }, deletedWhen === '' ? t('bin.deletedUnknown') : t('bin.deletedAt', { when: deletedWhen })),
                            isPendingPurge && h('div', { className: 'dsh-session-trash-bin-warning', role: 'alert' }, t('bin.purgeWarning'))),
                          h('div', { className: 'dsh-session-trash-bin-actions' }, actions));
                      }))),
            restoringId !== null && h('p', { className: 'dsh-session-trash-working', role: 'status' }, t('bin.restoringStatus', { title: restoringTitle })),
            purgingId !== null && h('p', { className: 'dsh-session-trash-working', role: 'status' }, t('bin.purgingStatus', { title: purgingTitle })),
            restoreError !== null && h('p', { ref: errorRef, tabIndex: -1, className: 'dsh-session-trash-error dsh-session-trash-error-inline', role: 'alert' }, restoreError),
            h('div', { className: 'dsh-session-trash-footer' },
              h('button', {
                type: 'button',
                className: 'dsh-session-trash-button dsh-session-trash-outline',
                disabled: loading || busyAction || pendingPurge !== null,
                onClick: () => { void load(); },
              }, t('bin.refresh')),
              h('button', {
                type: 'button',
                className: 'dsh-session-trash-button dsh-session-trash-outline',
                disabled: busyAction,
                onClick: close,
              }, t('bin.close')))));
        }

        function TrashBinOverlay() {
          const bin = React.useSyncExternalStore(binStore.subscribe, binStore.get, binStore.get);
          if (!bin.open) return null;
          return h(React.Fragment, null,
            h('style', null, css),
            h(TrashBinDialog, { returnFocus: bin.returnFocus }));
        }

        ctx.slots.inject('sidebar.workspaces.session.menu.item', () => ctx.slots.register({
          name: 'sidebar.workspaces.session.menu.item',
          id: 'session-trash.delete',
          order: 600,
        }, DeleteSessionItem));

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'session-trash.confirm',
          order: 100,
        }, TrashOverlay));

        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'session-trash.bin',
          order: 100,
        }, TrashFooterButton));

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'session-trash.bin',
          order: 101,
        }, TrashBinOverlay));

      },
    };
  },
});
