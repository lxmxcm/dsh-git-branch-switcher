/**
 * Browser half of the minimal multi-root Git branch switcher.
 *
 * It registers one native right-sidebar tab with the host's
 * `sidebarRightTabs` service and contributes a guide card for the start page.
 * The tab lists every Git repository this Host reports for the session's
 * multi-root workspace as `repo (branch)` chips and opens a local-branch menu
 * on click. All reads and the switch itself go through the Host half over the
 * Connection RPC channel `/git-branch-switcher`; the page never runs Git.
 */
window.__ModuleLoader__.load({
  id: '@local/git-branch-switcher',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const createPortal = ReactDOM.createPortal

    const NS = 'gitBranchSwitcher'
    const CHANNEL = '/api'
    const ENDPOINT_PREFIX = 'git-branch-switcher'

    const dictionaries = {
      en: {
        switchBranchFor: 'Switch branch for {repo} — current: {branch}',
        localBranches: 'Local branches',
        loadingBranches: 'Loading branches…',
        noLocalBranches: 'No local branches',
        switchingTo: 'Switching to {branch}…',
        branchesFailed: 'Could not read branches: {message}',
        checkoutFailed: 'Branch switch failed: {message}',
        diffFailed: 'Failed to read the diff: {message}',
        unavailable: 'Git unavailable',
        unavailableHint: 'Git branch information is unavailable: {message}',
        detachedHead: 'Detached HEAD at {hash}',
        noCommits: 'No commits yet',
        detachedShort: 'detached {hash}',
        noCommitsShort: 'no commits',
        retryHint: 'Retry reading Git information',
        tabTitle: 'Branches',
        tabDescription: 'Switch local branches for the workspace repositories.',
        panelTitle: 'Git branches',
        panelSubtitle: 'Writable repositories in the current session workspace directory.',
        noChanges: 'No changes',
        untracked: '{count} untracked',
        changed: 'Changed',
        local: 'Local',
        commitOrPush: 'Commit or push',
        changesUnavailable: 'Stats unavailable',
        changesTabTitle: 'Git changes',
        stagedGroup: 'Staged',
        changesGroup: 'Changes',
        untrackedGroup: 'Untracked',
        stageAll: 'Stage all',
        unstageAll: 'Unstage all',
        stage: 'Stage',
        unstage: 'Unstage',
        commitMessage: 'Commit message',
        commit: 'Commit',
        push: 'Push',
        committing: 'Committing…',
        pushing: 'Pushing…',
        stagedCount: '{count} staged',
        noStaged: 'Nothing staged',
        noWorkingChanges: 'No working-tree changes.',
        committed: 'Committed.',
        pushed: 'Pushed.',
        diffEmpty: 'No textual diff.',
        diffBinary: 'Binary file; no textual diff.',
        selectFile: 'Select a file to see its diff.',
        createBranch: 'New branch',
        newBranchPlaceholder: 'New branch name',
        create: 'Create',
        creating: 'Creating…',
        serversTitle: 'Servers',
        serversEmpty: 'No saved remote servers.',
        noRepositories: 'No Git repositories in this workspace.',
        searchBranches: 'Search branches',
        noMatchingBranches: 'No matching branches',
        refreshBranches: 'Refresh branches',
      },
      zh: {
        switchBranchFor: '切换 {repo} 的分支 — 当前：{branch}',
        localBranches: '本地分支',
        loadingBranches: '正在读取分支…',
        noLocalBranches: '没有本地分支',
        switchingTo: '正在切换到 {branch}…',
        branchesFailed: '无法读取分支：{message}',
        checkoutFailed: '切换分支失败：{message}',
        diffFailed: '读取改动失败：{message}',
        unavailable: 'Git 不可用',
        unavailableHint: '无法获取 Git 分支信息：{message}',
        detachedHead: '游离 HEAD（{hash}）',
        noCommits: '尚无提交',
        detachedShort: '游离 {hash}',
        noCommitsShort: '无提交',
        retryHint: '重试读取 Git 信息',
        tabTitle: '分支',
        tabDescription: '切换工作区中各仓库的本地分支。',
        panelTitle: 'Git 分支管理',
        panelSubtitle: '当前会话工作区目录中可读写的仓库。',
        noChanges: '无变更',
        untracked: '{count} 个未跟踪',
        changed: '有变更',
        local: '本地',
        commitOrPush: '提交或推送',
        changesUnavailable: '统计不可用',
        changesTabTitle: 'Git 改动',
        stagedGroup: '已暂存',
        changesGroup: '更改',
        untrackedGroup: '未跟踪',
        stageAll: '全部暂存',
        unstageAll: '全部取消暂存',
        stage: '暂存',
        unstage: '取消暂存',
        commitMessage: '提交信息',
        commit: '提交',
        push: '推送',
        committing: '提交中…',
        pushing: '推送中…',
        stagedCount: '已暂存 {count} 个文件',
        noStaged: '没有已暂存的改动',
        noWorkingChanges: '没有未提交的改动。',
        committed: '已提交。',
        pushed: '已推送。',
        diffEmpty: '没有文本改动。',
        diffBinary: '二进制文件，无法显示文本改动。',
        selectFile: '选择一个文件查看改动。',
        createBranch: '新建分支',
        newBranchPlaceholder: '新分支名',
        create: '创建',
        creating: '创建中…',
        serversTitle: '服务器',
        serversEmpty: '还没有保存的远程服务器。',
        noRepositories: '当前工作区没有可显示的 Git 仓库。',
        searchBranches: '搜索分支',
        noMatchingBranches: '没有匹配的分支',
        refreshBranches: '刷新分支',
      },
    }

    const CSS = `
      .gbs-root {
        box-sizing: border-box;
        flex: none;
        width: calc(
          100% -
          var(--dsh-composer-side-clearance) -
          var(--dsh-composer-side-clearance) -
          var(--dsh-composer-dock-inset) -
          var(--dsh-composer-dock-inset) -
          var(--dsh-composer-dock-inset) -
          var(--dsh-composer-dock-inset)
        );
        margin: 0 auto;
      }
      .gbs-bar {
        box-sizing: border-box;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 10px;
        width: 100%;
        max-width: calc(
          var(--dsh-composer-card-max-width) -
          var(--dsh-composer-dock-inset) -
          var(--dsh-composer-dock-inset) -
          var(--dsh-composer-dock-inset) -
          var(--dsh-composer-dock-inset)
        );
        margin: 0 auto;
        padding: 5px 12px;
        border: 0;
        --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
        border-radius: var(--dsw-radius-md);
        background: var(--dsw-specific-menu);
        backdrop-filter: var(--dsw-menu-backdrop-filter);
        box-shadow: var(--dsw-elevation-panel);
        color: var(--dsw-alias-label-secondary);
        font-size: 12px;
        line-height: 1;
      }
      .gbs-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        max-width: 320px;
      }
      .gbs-name {
        max-width: 140px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        color: var(--dsw-alias-label-secondary);
      }
      .gbs-branch {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        max-width: 170px;
        height: 24px;
        padding: 0 8px;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: 999px;
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
        transition: background-color 120ms ease, border-color 120ms ease;
      }
      .gbs-branch:hover {
        background: var(--dsw-alias-interactive-bg-hover);
        border-color: var(--dsw-alias-border-l3);
      }
      .gbs-branch:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 1px;
      }
      .gbs-branch.is-open {
        background: var(--dsw-alias-interactive-bg-active);
        border-color: var(--dsw-alias-border-l3);
      }
      .gbs-branch-label {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .gbs-chevron {
        flex: none;
        display: block;
        color: var(--dsw-alias-label-tertiary);
      }
      .gbs-unavailable {
        display: inline-flex;
        align-items: center;
        height: 24px;
        max-width: 260px;
        padding: 0 10px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        border: 1px dashed var(--dsw-alias-border-l2);
        border-radius: 999px;
        background: transparent;
        color: var(--dsw-alias-label-tertiary);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
      }
      .gbs-unavailable:hover {
        border-color: var(--dsw-alias-border-l3);
        color: var(--dsw-alias-label-secondary);
      }
      .gbs-unavailable:focus-visible,
      .gbs-retry:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 1px;
      }
      .gbs-retry {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        padding: 0;
        border: 1px solid var(--dsw-alias-border-l2);
        border-radius: 999px;
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-state-warn-primary);
        font: inherit;
        font-size: 12px;
        line-height: 1;
        cursor: pointer;
      }
      .gbs-retry:hover {
        background: var(--dsw-alias-interactive-bg-hover);
      }
      .gbs-menu {
        position: fixed;
        z-index: 1000;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        min-width: 200px;
        max-width: 320px;
        max-height: min(360px, calc(100vh - 16px));
        padding: 4px;
        border: 0;
        border-radius: var(--dsw-radius-lg);
        background: var(--dsw-specific-menu);
        backdrop-filter: var(--dsw-menu-backdrop-filter);
        box-shadow: var(--dsw-elevation-panel);
        color: var(--dsw-alias-label-primary);
        font-size: 12px;
        line-height: 1.35;
      }
      .gbs-menu-head {
        display: flex;
        align-items: baseline;
        gap: 6px;
        min-width: 0;
        padding: 4px 8px 6px;
      }
      .gbs-menu-title {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
        color: var(--dsw-alias-label-primary);
        font-weight: 600;
      }
      .gbs-menu-caption {
        flex: none;
        margin-left: auto;
        color: var(--dsw-alias-label-tertiary);
        font-size: 11px;
      }
      .gbs-menu-list {
        display: flex;
        flex-direction: column;
        gap: 1px;
        min-height: 0;
        max-height: 260px;
        overflow: auto;
      }
      .gbs-menu-item {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        height: 28px;
        padding: 0 8px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 12px;
        text-align: left;
        cursor: pointer;
      }
      .gbs-menu-item:hover {
        background: var(--dsw-alias-interactive-bg-hover);
      }
      .gbs-menu-item:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: -2px;
      }
      .gbs-menu-item[aria-checked="true"] {
        color: var(--dsw-alias-brand-primary);
        font-weight: 600;
      }
      .gbs-menu-item[aria-disabled="true"] {
        opacity: 0.6;
        cursor: default;
      }
      .gbs-menu-item-name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .gbs-menu-note {
        padding: 6px 8px;
        color: var(--dsw-alias-label-tertiary);
      }
      .gbs-menu-error {
        margin: 4px 2px 2px;
        padding: 6px 8px;
        border-radius: 6px;
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-error);
        word-break: break-word;
        white-space: pre-wrap;
        max-height: 96px;
        overflow: auto;
      }
      .gbs-spin {
        flex: none;
        animation: gbs-spin 800ms linear infinite;
      }
      @keyframes gbs-spin {
        to { transform: rotate(360deg); }
      }
      @media (prefers-reduced-motion: reduce) {
        .gbs-spin { animation-duration: 2000ms; }
      }
    `

    function Chevron() {
      return h(
        'svg',
        {
          className: 'gbs-chevron',
          width: 10,
          height: 10,
          viewBox: '0 0 10 10',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        h('path', {
          d: 'M2.2 3.8 5 6.6 7.8 3.8',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function CheckIcon() {
      return h(
        'svg',
        { width: 12, height: 12, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false', style: { flex: 'none' } },
        h('path', {
          d: 'M2.5 6.3 5 8.7 9.5 3.4',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function Spinner() {
      return h(
        'svg',
        { className: 'gbs-spin', width: 11, height: 11, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('circle', {
          cx: 6,
          cy: 6,
          r: 4.6,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeOpacity: 0.3,
        }),
        h('path', {
          d: 'M6 1.4 A4.6 4.6 0 0 1 10.6 6',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
        }),
      )
    }

    /** Keep a bounded error message while preserving the lines Git lists. */
    function truncateText(text, max) {
      const value = typeof text === 'string' ? text.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').trim() : ''
      if (value.length <= max) return value
      return `${value.slice(0, Math.max(0, max - 1))}…`
    }

    /** Read a Host failure or transport rejection as display text. */
    function errorMessage(error) {
      if (!error) return 'Unknown error'
      if (typeof error === 'string') return error
      if (typeof error.message === 'string' && error.message.length > 0) return error.message
      return String(error)
    }

    function isAbortError(error) {
      return error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
    }

    async function callRemoteServers(endpoint, payload) {
      let response
      try {
        response = await fetch('/remote-servers-api', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ endpoint, payload: payload ?? {} }),
        })
      } catch (error) {
        throw new Error(error instanceof Error ? error.message : String(error))
      }
      let envelope
      try {
        envelope = await response.json()
      } catch {
        throw new Error(`Remote servers route failed (${response.status})`)
      }
      if (envelope === null || typeof envelope !== 'object' || envelope.ok !== true) {
        const message =
          envelope !== null && typeof envelope === 'object' && envelope.error !== undefined
            ? String(envelope.error.message ?? '')
            : ''
        throw new Error(message === '' ? `Remote servers route failed (${response.status})` : message)
      }
      return envelope.value
    }

    /** Validate the Host state payload down to the fields this view renders. */
    function normalizeChanges(value) {
      if (!value || typeof value !== 'object') return null
      const count = number => (typeof number === 'number' && Number.isFinite(number) && number > 0 ? Math.floor(number) : 0)
      return {
        added: count(value.added),
        deleted: count(value.deleted),
        files: count(value.files),
        untracked: count(value.untracked),
        dirty: value.dirty === true,
      }
    }

    function readRepositories(value) {
      if (!value || !Array.isArray(value.repositories)) return []
      return value.repositories
        .filter(
          repository =>
            repository &&
            typeof repository.root === 'string' &&
            typeof repository.path === 'string' &&
            typeof repository.name === 'string',
        )
        .map(repository => ({
          root: repository.root,
          path: repository.path,
          name: repository.name,
          branch:
            typeof repository.branch === 'string' && repository.branch.length > 0 ? repository.branch : null,
          head: typeof repository.head === 'string' && repository.head.length > 0 ? repository.head : null,
          changes: normalizeChanges(repository.changes),
        }))
    }

    function BranchMenu(props) {
      const { open, branches, branchesStatus, branchesError, switching, actionError, t, onClose, onChoose } = props
      const menuRef = React.useRef(null)
      const [position, setPosition] = React.useState({ top: open.rect.bottom + 6, left: open.rect.left })
      const [ready, setReady] = React.useState(false)

      React.useLayoutEffect(() => {
        const element = menuRef.current
        if (!element) return
        const margin = 8
        const box = element.getBoundingClientRect()
        let top = open.rect.bottom + 6
        if (top + box.height > window.innerHeight - margin) {
          const above = open.rect.top - box.height - 6
          top = above >= margin ? above : Math.max(margin, window.innerHeight - box.height - margin)
        }
        const left = Math.max(margin, Math.min(open.rect.left, window.innerWidth - box.width - margin))
        setPosition(current => (current.top === top && current.left === left ? current : { top, left }))
        setReady(true)
      }, [open.rect, branches, branchesStatus, branchesError, actionError, switching, t])

      React.useEffect(() => {
        const onPointerDown = event => {
          if (menuRef.current && menuRef.current.contains(event.target)) return
          if (open.button && open.button.contains(event.target)) return
          onClose(false)
        }
        const onKeyDown = event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          onClose(true)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open.button, onClose])

      React.useEffect(() => {
        const onScroll = event => {
          if (menuRef.current && menuRef.current.contains(event.target)) return
          onClose(false)
        }
        const onResize = () => onClose(false)
        window.addEventListener('scroll', onScroll, true)
        window.addEventListener('resize', onResize)
        return () => {
          window.removeEventListener('scroll', onScroll, true)
          window.removeEventListener('resize', onResize)
        }
      }, [onClose])

      React.useEffect(() => {
        if (!ready || branchesStatus !== 'ready') return
        const element = menuRef.current
        if (!element || element.contains(document.activeElement)) return
        const target =
          element.querySelector('[data-gbs-item][data-current="true"]') || element.querySelector('[data-gbs-item]')
        if (target) target.focus()
      }, [ready, branchesStatus, branches, t])

      const onMenuKeyDown = event => {
        if (event.key === 'Tab') {
          event.preventDefault()
          onClose(true)
          return
        }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
        const items = Array.from(menuRef.current?.querySelectorAll('[data-gbs-item]') ?? [])
        if (items.length === 0) return
        event.preventDefault()
        const index = items.indexOf(document.activeElement)
        let next
        if (event.key === 'Home') next = 0
        else if (event.key === 'End') next = items.length - 1
        else if (event.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % items.length
        else next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length
        items[next].focus()
      }

      const header = h(
        'div',
        { className: 'gbs-menu-head' },
        h('span', { className: 'gbs-menu-title', title: open.name }, open.name),
        h('span', { className: 'gbs-menu-caption' }, t('localBranches')),
      )

      const stateNote =
        open.branch === null
          ? h(
              'div',
              { className: 'gbs-menu-note' },
              open.head ? t('detachedHead', { hash: open.head }) : t('noCommits'),
            )
          : null

      let body
      if (branchesStatus === 'loading') {
        body = h('div', { className: 'gbs-menu-note', role: 'status' }, t('loadingBranches'))
      } else if (branchesStatus === 'error') {
        body = h(
          'div',
          { className: 'gbs-menu-error', role: 'alert' },
          t('branchesFailed', { message: truncateText(errorMessage(branchesError), 240) }),
        )
      } else if (branches.length === 0) {
        body = h('div', { className: 'gbs-menu-note' }, t('noLocalBranches'))
      } else {
        body = h(
          'div',
          { className: 'gbs-menu-list', role: 'menu', 'aria-label': t('localBranches') },
          branches.map(name => {
            const current = name === open.branch
            return h(
              'button',
              {
                key: name,
                type: 'button',
                role: 'menuitemradio',
                'aria-checked': current ? 'true' : 'false',
                'data-gbs-item': '',
                'data-current': current ? 'true' : undefined,
                className: 'gbs-menu-item' + (current ? ' is-current' : ''),
                'aria-disabled': switching !== null ? 'true' : undefined,
                tabIndex: -1,
                title: name,
                onClick: () => {
                  if (switching === null) onChoose(name)
                },
              },
              h('span', { className: 'gbs-menu-item-name' }, name),
              switching === name ? h(Spinner) : current ? h(CheckIcon) : null,
            )
          }),
        )
      }

      const footer =
        switching !== null
          ? h('div', { className: 'gbs-menu-note', role: 'status' }, t('switchingTo', { branch: switching }))
          : null
      const errorLine = actionError
        ? h(
            'div',
            { className: 'gbs-menu-error', role: 'alert' },
            t('checkoutFailed', { message: truncateText(errorMessage(actionError), 240) }),
          )
        : null

      return createPortal(
        h(
          'div',
          {
            ref: menuRef,
            className: 'gbs-menu',
            role: 'group',
            'aria-label': t('localBranches'),
            style: {
              top: `${position.top}px`,
              left: `${position.left}px`,
              visibility: ready ? 'visible' : 'hidden',
            },
            onKeyDown: onMenuKeyDown,
          },
          header,
          stateNote,
          body,
          footer,
          errorLine,
        ),
        document.body,
      )
    }

    function GitBranchSwitcher(props) {
      const { sessionId, callHost } = props
      const t = typeof props.t === 'function' ? props.t : (key, params) => (params ? key : key)

      const [status, setStatus] = React.useState('idle')
      const [repositories, setRepositories] = React.useState([])
      const [loadError, setLoadError] = React.useState(null)
      const [reloadKey, setReloadKey] = React.useState(0)
      const [open, setOpen] = React.useState(null)
      const [menu, setMenu] = React.useState({ status: 'idle', branches: [], error: null })
      const [switching, setSwitching] = React.useState(null)
      const [actionError, setActionError] = React.useState(null)
      const triggerRef = React.useRef(null)

      React.useEffect(() => {
        if (!sessionId) {
          setStatus('idle')
          setRepositories([])
          setLoadError(null)
          return
        }
        const controller = new AbortController()
        let cancelled = false
        setStatus(previous => (repositories.length > 0 ? previous : 'loading'))
        callHost('state', { sessionId }, controller.signal)
          .then(result => {
            if (cancelled) return
            if (result && result.ok) {
              setRepositories(readRepositories(result.value))
              setLoadError(null)
              setStatus('ready')
            } else {
              setLoadError(result?.error ?? { message: 'The Host returned no result.' })
              setStatus(repositories.length > 0 ? 'ready' : 'error')
            }
          })
          .catch(error => {
            if (cancelled || isAbortError(error)) return
            setLoadError({ message: errorMessage(error) })
            setStatus(repositories.length > 0 ? 'ready' : 'error')
          })
        return () => {
          cancelled = true
          controller.abort()
        }
        // `repositories` is read for the quiet-reload decision only.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [sessionId, reloadKey, callHost])

      React.useEffect(() => {
        const onFocus = () => setReloadKey(key => key + 1)
        window.addEventListener('focus', onFocus)
        return () => window.removeEventListener('focus', onFocus)
      }, [])

      React.useEffect(() => {
        setOpen(null)
        setSwitching(null)
        setActionError(null)
        setRepositories([])
        setStatus('loading')
        setLoadError(null)
      }, [sessionId])

      React.useEffect(() => {
        if (!open) {
          setMenu({ status: 'idle', branches: [], error: null })
          return
        }
        setMenu({ status: 'loading', branches: [], error: null })
        setActionError(null)
        const controller = new AbortController()
        let cancelled = false
        callHost('branches', { sessionId, root: open.root }, controller.signal)
          .then(result => {
            if (cancelled) return
            if (result && result.ok) {
              const list = Array.isArray(result.value?.branches)
                ? result.value.branches.filter(name => typeof name === 'string')
                : []
              setMenu({ status: 'ready', branches: list, error: null })
            } else {
              setMenu({ status: 'error', branches: [], error: result?.error ?? { message: 'The Host returned no result.' } })
            }
          })
          .catch(error => {
            if (cancelled || isAbortError(error)) return
            setMenu({ status: 'error', branches: [], error: { message: errorMessage(error) } })
          })
        return () => {
          cancelled = true
          controller.abort()
        }
        // The effect keys off the opened repository only.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [open?.root, sessionId, callHost])

      const toggleMenu = React.useCallback((event, repository) => {
        const button = event.currentTarget
        triggerRef.current = button
        setOpen(current => {
          if (current && current.root === repository.root) return null
          const rect = button.getBoundingClientRect()
          return {
            root: repository.root,
            name: repository.name,
            branch: repository.branch,
            head: repository.head,
            button,
            rect: {
              top: rect.top,
              left: rect.left,
              bottom: rect.bottom,
              width: rect.width,
              height: rect.height,
            },
          }
        })
      }, [])

      const closeMenu = React.useCallback(
        restoreFocus => {
          if (switching !== null) return
          const active = document.activeElement
          const insideMenu = active instanceof Element && active.closest('.gbs-menu') !== null
          setOpen(null)
          if (restoreFocus && (insideMenu || !active || active === document.body)) {
            const button = triggerRef.current
            if (button && button.isConnected) button.focus()
          }
        },
        [switching],
      )

      const chooseBranch = React.useCallback(
        async branch => {
          if (!open || switching !== null) return
          setActionError(null)
          setSwitching(branch)
          try {
            const result = await callHost('checkout', { sessionId, root: open.root, branch })
            if (result && result.ok) {
              setRepositories(readRepositories(result.value))
              setStatus('ready')
              setSwitching(null)
              setOpen(null)
              const button = triggerRef.current
              if (button && button.isConnected) button.focus()
            } else {
              setActionError(result?.error ?? { message: 'The Host returned no result.' })
              setSwitching(null)
            }
          } catch (error) {
            setActionError({ message: errorMessage(error) })
            setSwitching(null)
          }
        },
        [open, switching, callHost, sessionId],
      )

      if (!sessionId) return null

      const style = h('style', { key: 'gbs-style' }, CSS)
      const unavailableReason = truncateText(errorMessage(loadError), 300)

      if (status === 'loading' && repositories.length === 0) return null

      if (status === 'error' && repositories.length === 0) {
        return h(
          'div',
          { className: 'gbs-root' },
          style,
          h(
            'div',
            { className: 'gbs-bar' },
            h(
              'button',
              {
                type: 'button',
                className: 'gbs-unavailable',
                title: t('unavailableHint', { message: unavailableReason }),
                'aria-label': t('retryHint'),
                onClick: () => setReloadKey(key => key + 1),
              },
              t('unavailable'),
            ),
          ),
        )
      }

      if (repositories.length === 0) return null

      const chips = []
      repositories.forEach(repository => {
        const isOpen = open?.root === repository.root
        const label = repository.branch
          ? repository.branch
          : repository.head
            ? t('detachedShort', { hash: repository.head })
            : t('noCommitsShort')
        const fullTitle = repository.branch
          ? repository.branch
          : repository.head
            ? t('detachedHead', { hash: repository.head })
            : t('noCommits')
        chips.push(
          h(
            'span',
            { key: repository.root, className: 'gbs-chip' },
            h('span', { className: 'gbs-name', title: repository.path }, repository.name),
            h(
              'button',
              {
                type: 'button',
                className: 'gbs-branch' + (isOpen ? ' is-open' : ''),
                title: fullTitle,
                'aria-haspopup': 'menu',
                'aria-expanded': isOpen ? 'true' : 'false',
                'aria-label': t('switchBranchFor', { repo: repository.name, branch: fullTitle }),
                onClick: event => toggleMenu(event, repository),
              },
              h('span', { className: 'gbs-branch-label' }, label),
              h(Chevron),
            ),
          ),
        )
      })
      if (loadError && status === 'ready') {
        chips.push(
          h(
            'button',
            {
              key: 'gbs-retry',
              type: 'button',
              className: 'gbs-retry',
              title: t('unavailableHint', { message: unavailableReason }),
              'aria-label': t('retryHint'),
              onClick: () => setReloadKey(key => key + 1),
            },
            '!',
          ),
        )
      }

      const menuElement = open
        ? h(BranchMenu, {
            key: open.root,
            open,
            branches: menu.branches,
            branchesStatus: menu.status,
            branchesError: menu.error,
            switching,
            actionError,
            t,
            onClose: closeMenu,
            onChoose: chooseBranch,
          })
        : null

      return h('div', { className: 'gbs-root' }, style, h('div', { className: 'gbs-bar' }, chips), menuElement)
    }

    const TAB_ID = 'git-branch-switcher:branches'
    const TAB_CSS = `
      .gbs-tab { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--dsw-alias-label-primary); font-size: 12px; }
      .gbs-tab-head { display: flex; align-items: center; gap: 8px; padding: 10px 12px 4px; flex: none; }
      .gbs-tab-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
      .gbs-tab-refresh { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer; }
      .gbs-tab-refresh:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .gbs-tab-refresh:focus-visible, .gbs-tab-branch:focus-visible, .gbs-tab-item:focus-visible, .gbs-tab-retry:focus-visible, .gbs-tab-search input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
      .gbs-tab-list { flex: 1; min-height: 0; overflow: auto; padding: 0 8px 12px; display: flex; flex-direction: column; gap: 2px; }
      .gbs-tab-repo { display: flex; flex-direction: column; gap: 2px; }
      .gbs-tab-repo-row { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 6px 4px; }
      .gbs-tab-repo-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); }
      .gbs-tab-branch { display: inline-flex; align-items: center; gap: 4px; max-width: 62%; min-width: 0; height: 24px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; }
      .gbs-tab-branch:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .gbs-tab-branch.is-open { background: var(--dsw-alias-interactive-bg-active); border-color: var(--dsw-alias-border-l3); }
      .gbs-tab-branch-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-tab-branches { margin: 0 0 6px 8px; padding: 7px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 6px 18px rgba(0, 0, 0, .10); }
      .gbs-tab-search { display: flex; align-items: center; gap: 6px; padding: 2px 4px 4px; }
      .gbs-tab-search input { flex: 1; min-width: 0; height: 24px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none; }
      .gbs-tab-search input:focus { border-color: var(--dsw-alias-brand-primary); }
      .gbs-tab-menu { display: flex; flex-direction: column; gap: 1px; max-height: 220px; overflow: auto; }
      .gbs-tab-item { display: flex; align-items: center; gap: 8px; width: 100%; height: 26px; padding: 0 8px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
      .gbs-tab-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .gbs-tab-item[aria-checked="true"] { color: var(--dsw-alias-brand-primary); font-weight: 600; }
      .gbs-tab-item[aria-disabled="true"] { opacity: 0.6; cursor: default; }
      .gbs-tab-item-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-tab-note { padding: 6px 8px; color: var(--dsw-alias-label-tertiary); }
      .gbs-tab-error { margin: 4px 2px; padding: 6px 8px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-error); white-space: pre-wrap; word-break: break-word; max-height: 120px; overflow: auto; }
      .gbs-tab-empty { padding: 28px 16px; color: var(--dsw-alias-label-tertiary); text-align: center; line-height: 1.55; }
      .gbs-tab-retry { display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }
      .gbs-tab-retry:hover { border-color: var(--dsw-alias-border-l3); }
      .gbs-chevron { flex: none; display: block; color: var(--dsw-alias-label-tertiary); }
      .gbs-tab-spin { animation: gbs-tab-spin 800ms linear infinite; }
      .gbs-branch-title { padding: 2px 4px 5px; color: var(--dsw-alias-label-tertiary); font-size: 11px; font-weight: 600; letter-spacing: .04em; }
      .gbs-branch-new { display: flex; align-items: center; gap: 6px; width: 100%; height: 28px; margin-top: 6px; padding: 0 6px; border: 0; border-top: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
      .gbs-branch-new:hover { color: var(--dsw-alias-label-primary); }
      .gbs-branch-create { display: flex; align-items: center; gap: 6px; margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--dsw-alias-border-l1); }
      .gbs-branch-create input { flex: 1; min-width: 0; height: 26px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none; }
      .gbs-branch-create button { height: 26px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; cursor: pointer; }
      .gbs-branch-create button:disabled { opacity: .5; cursor: default; }
      .gbs-branch-picker { display: flex; flex-direction: column; max-height: 420px; overflow: auto; padding: 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 14px 34px rgba(0, 0, 0, .18); color: var(--dsw-alias-label-primary); font-size: 12px; }
      .gbs-branch-picker .gbs-branch-title { padding: 2px 4px 6px; }
      .gbs-branch-search { width: 100%; box-sizing: border-box; height: 32px; margin: 0 0 6px; padding: 0 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none; }
      .gbs-branch-search:focus { border-color: var(--dsw-alias-brand-primary); }
      .gbs-branch-picker-list { display: flex; flex-direction: column; gap: 1px; max-height: 240px; overflow: auto; }
      .gbs-branch-item { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 30px; padding: 0 8px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
      .gbs-branch-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .gbs-branch-item.is-current { color: var(--dsw-alias-brand-primary); font-weight: 600; }
      .gbs-branch-item-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-branch-refresh { align-self: flex-start; margin-top: 6px; padding: 2px 8px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 999px; background: transparent; color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 11px; cursor: pointer; }
      .gbs-branch-refresh:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l3); }
      .gbs-branch-picker .gbs-branch-create { margin-top: 6px; }
      .gbs-branch-picker .gbs-branch-new { margin-top: 6px; }
      .gbs-servers { display: flex; flex-direction: column; max-height: 360px; overflow: auto; padding: 6px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 12px 28px rgba(0, 0, 0, .18); color: var(--dsw-alias-label-primary); font-size: 12px; }
      .gbs-servers-title { padding: 4px 6px 6px; color: var(--dsw-alias-label-tertiary); font-size: 11px; font-weight: 600; letter-spacing: .04em; }
      .gbs-server-item { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 30px; padding: 4px 6px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
      .gbs-server-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .gbs-server-item.is-current { color: var(--dsw-alias-brand-primary); font-weight: 600; }
      .gbs-server-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 22px; height: 22px; border-radius: 5px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
      .gbs-server-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-server-host { color: var(--dsw-alias-label-tertiary); font-size: 10px; max-width: 90px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-servers-note { padding: 8px 6px; color: var(--dsw-alias-label-tertiary); }
      .gbs-servers-error { padding: 6px; color: var(--dsw-alias-label-error); white-space: pre-wrap; word-break: break-word; max-height: 120px; overflow: auto; }
      @keyframes gbs-tab-spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) { .gbs-tab-spin { animation-duration: 2000ms; } }
      .gbs-ws { display: flex; flex-direction: column; padding: 8px 2px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
      .gbs-ws:last-child { border-bottom: 0; }
      .gbs-ws-head { display: flex; align-items: center; gap: 8px; width: 100%; padding: 4px 4px 6px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 14px; font-weight: 500; text-align: left; cursor: pointer; }
      .gbs-ws-head:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .gbs-ws-head .gbs-chevron { flex: none; transition: transform 120ms ease; }
      .gbs-ws-head.is-collapsed .gbs-chevron { transform: rotate(-90deg); }
      .gbs-ws-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-ws-rows { display: flex; flex-direction: column; gap: 2px; padding: 2px 0 0 2px; }
      .gbs-row { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 34px; padding: 4px 6px; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; text-align: left; }
      .gbs-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .gbs-row-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 26px; height: 26px; border-radius: 7px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
      .gbs-row-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-row-muted { color: var(--dsw-alias-label-tertiary); }
      .gbs-changes-add { color: var(--dsw-alias-state-success-primary, #2f9e5f); }
      .gbs-changes-del { color: var(--dsw-alias-state-error-primary, #d9534f); margin-left: 4px; }
      .gbs-branch-row { cursor: pointer; }
      .gbs-branch-row .gbs-chevron { flex: none; margin-left: auto; transition: transform 120ms ease; }
      .gbs-branch-row.is-open .gbs-chevron { transform: rotate(180deg); }
      .gbs-ws-rows .gbs-tab-branches { margin: 2px 0 4px 36px; }
      .gbs-row.is-action { cursor: pointer; }
    `

    function DiffIcon() {
      return h(
        'svg',
        { width: 16, height: 16, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M4 5.5h12M4 9h8M4 12.5h5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
        h('path', { d: 'M13 15.5h4', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
      )
    }

    function MonitorIcon() {
      return h(
        'svg',
        { width: 16, height: 16, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('rect', { x: 3.5, y: 4.5, width: 13, height: 9, rx: 1.5, stroke: 'currentColor', strokeWidth: 1.5 }),
        h('path', { d: 'M10 13.5V17M7.5 17h5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
      )
    }

    function CommitIcon() {
      return h(
        'svg',
        { width: 16, height: 16, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M2.5 10h5M12.5 10h5', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
        h('circle', { cx: 10, cy: 10, r: 2.6, stroke: 'currentColor', strokeWidth: 1.5 }),
      )
    }

    function BranchGlyph({ size = 16 } = {}) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M6 4v10', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
        h('circle', { cx: 6, cy: 4, r: 2.2, fill: 'currentColor' }),
        h('circle', { cx: 6, cy: 16, r: 2.2, fill: 'currentColor' }),
        h('path', { d: 'M6 9h5.5a3 3 0 0 1 3 3v2', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }),
        h('circle', { cx: 14.5, cy: 17, r: 2.2, fill: 'currentColor' }),
      )
    }

    function RefreshIcon() {
      return h(
        'svg',
        { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('path', {
          d: 'M13 8a5 5 0 1 1-1.5-3.6M13 2.5V5h-2.5',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    function TabSpinner() {
      return h(
        'svg',
        { className: 'gbs-tab-spin', width: 11, height: 11, viewBox: '0 0 12 12', 'aria-hidden': 'true', focusable: 'false' },
        h('circle', { cx: 6, cy: 6, r: 4.6, fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeOpacity: 0.3 }),
        h('path', { d: 'M6 1.4 A4.6 4.6 0 0 1 10.6 6', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
      )
    }

    function ServerIcon() {
      return h(
        'svg',
        { width: 14, height: 14, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': 'true', focusable: 'false' },
        h('rect', { x: 3.5, y: 3.5, width: 13, height: 5.5, rx: 1.2, stroke: 'currentColor', strokeWidth: 1.3 }),
        h('rect', { x: 3.5, y: 11, width: 13, height: 5.5, rx: 1.2, stroke: 'currentColor', strokeWidth: 1.3 }),
        h('circle', { cx: 6.2, cy: 6.25, r: 0.9, fill: 'currentColor' }),
        h('circle', { cx: 6.2, cy: 13.75, r: 0.9, fill: 'currentColor' }),
      )
    }

    function RemoteServerMenu(props) {
      const { t, anchor, servers, status, error, selected, busy, onSelect, onClose } = props
      const ref = React.useRef(null)
      React.useEffect(() => {
        const onDown = event => {
          if (ref.current && ref.current.contains(event.target)) return
          if (event.target.closest?.('[data-server-anchor]')) return
          onClose()
        }
        const onKey = event => {
          if (event.key === 'Escape') onClose()
        }
        document.addEventListener('mousedown', onDown, true)
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('mousedown', onDown, true)
          document.removeEventListener('keydown', onKey)
        }
      }, [onClose])
      const width = 300
      const left = Math.max(8, Math.min(anchor?.left ?? 8, window.innerWidth - width - 8))
      const top = anchor ? Math.min(anchor.bottom + 6, window.innerHeight - 80) : 8
      return createPortal(
        h(
          'div',
          { ref, className: 'gbs-servers', style: { position: 'fixed', top, left, width, zIndex: 2147483000 }, role: 'dialog', 'aria-label': t('serversTitle') },
          h('div', { className: 'gbs-servers-title' }, t('serversTitle')),
          h(
            'button',
            {
              type: 'button',
              className: 'gbs-server-item' + (selected === null ? ' is-current' : ''),
              onClick: () => onSelect(''),
              disabled: busy !== null,
            },
            h('span', { className: 'gbs-server-icon' }, h(MonitorIcon)),
            h('span', { className: 'gbs-server-name' }, t('local')),
            selected === null ? h(CheckIcon) : null,
          ),
          status === 'loading'
            ? h('div', { className: 'gbs-servers-note' }, t('loadingBranches'))
            : status === 'error'
              ? h('div', { className: 'gbs-servers-error' }, truncateText(errorMessage(error), 200))
              : servers.length === 0
                ? h('div', { className: 'gbs-servers-note' }, t('serversEmpty'))
                : servers.map(server =>
                    h(
                      'button',
                      {
                        type: 'button',
                        key: server.id,
                        className: 'gbs-server-item' + (selected?.id === server.id ? ' is-current' : ''),
                        title: server.host ? `${server.username ?? ''}@${server.host}` : server.label ?? server.id,
                        onClick: () => onSelect(server.id),
                        disabled: busy !== null,
                      },
                      h('span', { className: 'gbs-server-icon' }, h(ServerIcon)),
                      h('span', { className: 'gbs-server-name' }, server.label || server.host || server.id),
                      h('span', { className: 'gbs-server-host' }, server.host ?? ''),
                      selected?.id === server.id ? h(CheckIcon) : null,
                    ),
                  ),
        ),
        document.body,
      )
    }

    function BranchPicker(props) {
      const { t, anchor, branches, status, error, switching, current, actionError, creating, onChoose, onCreate, onRetry, onClose } = props
      const [query, setQuery] = React.useState('')
      const [createOpen, setCreateOpen] = React.useState(false)
      const [name, setName] = React.useState('')
      const ref = React.useRef(null)

      React.useEffect(() => {
        const onDown = event => {
          if (ref.current && ref.current.contains(event.target)) return
          if (event.target.closest?.('[data-branch-anchor]')) return
          onClose()
        }
        const onKey = event => {
          if (event.key === 'Escape') onClose()
        }
        document.addEventListener('mousedown', onDown, true)
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('mousedown', onDown, true)
          document.removeEventListener('keydown', onKey)
        }
      }, [onClose])

      const value = query.trim().toLowerCase()
      const filtered = value === '' ? branches : branches.filter(branch => branch.toLowerCase().includes(value))
      const width = Math.min(360, window.innerWidth - 16)
      const left = Math.max(8, Math.min(anchor?.left ?? 8, window.innerWidth - width - 8))
      const top = anchor
        ? anchor.bottom + 6 + 400 > window.innerHeight
          ? Math.max(8, anchor.top - 406)
          : anchor.bottom + 6
        : 8

      return createPortal(
        h(
          'div',
          {
            ref,
            className: 'gbs-branch-picker',
            style: { position: 'fixed', top, left, width, zIndex: 2147483000 },
            role: 'dialog',
            'aria-label': t('localBranches'),
          },
          h('div', { className: 'gbs-branch-title' }, t('localBranches')),
          h('input', {
            className: 'gbs-branch-search',
            type: 'text',
            value: query,
            placeholder: t('searchBranches'),
            'aria-label': t('searchBranches'),
            autoFocus: true,
            onChange: event => setQuery(event.target.value),
          }),
          status === 'loading'
            ? h('div', { className: 'gbs-servers-note' }, t('loadingBranches'))
            : status === 'error'
              ? h('div', { className: 'gbs-servers-error' }, t('branchesFailed', { message: truncateText(errorMessage(error), 200) }))
              : filtered.length === 0
                ? h('div', { className: 'gbs-servers-note' }, branches.length === 0 ? t('noLocalBranches') : t('noMatchingBranches'))
                : h(
                    'div',
                    { className: 'gbs-branch-picker-list' },
                    filtered.map(branch =>
                      h(
                        'button',
                        {
                          type: 'button',
                          key: branch,
                          className: 'gbs-branch-item' + (branch === current ? ' is-current' : ''),
                          disabled: switching !== null,
                          onClick: () => onChoose(branch),
                        },
                        h(BranchGlyph, { size: 14 }),
                        h('span', { className: 'gbs-branch-item-name' }, branch),
                        switching === branch ? h(TabSpinner) : branch === current ? h(CheckIcon) : null,
                      ),
                    ),
                  ),
          h(
            'button',
            { type: 'button', className: 'gbs-branch-refresh', onClick: onRetry, disabled: status === 'loading' },
            t('refreshBranches'),
          ),
          createOpen
            ? h(
                'div',
                { className: 'gbs-branch-create' },
                h('input', {
                  type: 'text',
                  value: name,
                  placeholder: t('newBranchPlaceholder'),
                  'aria-label': t('newBranchPlaceholder'),
                  autoFocus: true,
                  onChange: event => setName(event.target.value),
                  onKeyDown: event => {
                    if (event.key === 'Enter' && name.trim().length > 0 && !creating) onCreate(name.trim())
                    if (event.key === 'Escape') {
                      setCreateOpen(false)
                      setName('')
                    }
                  },
                }),
                h(
                  'button',
                  {
                    type: 'button',
                    disabled: creating || name.trim().length === 0,
                    onClick: () => {
                      if (name.trim().length > 0 && !creating) onCreate(name.trim())
                    },
                  },
                  creating ? t('creating') : t('create'),
                ),
              )
            : h(
                'button',
                { type: 'button', className: 'gbs-branch-new', onClick: () => setCreateOpen(true) },
                '+ ' + t('createBranch'),
              ),
          actionError
            ? h('div', { className: 'gbs-servers-error' }, t('checkoutFailed', { message: truncateText(errorMessage(actionError), 200) }))
            : null,
        ),
        document.body,
      )
    }

    function BranchSidebarTab(props) {
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const sessionId = props.sessionId ?? props.scope?.sessionId
      const callHost = props.callHost
      const [status, setStatus] = React.useState('idle')
      const [repositories, setRepositories] = React.useState([])
      const [loadError, setLoadError] = React.useState(null)
      const [reloadKey, setReloadKey] = React.useState(0)
      const [openRoot, setOpenRoot] = React.useState(null)
      const [branches, setBranches] = React.useState({ status: 'idle', list: [], error: null })
      const [branchReloadKey, setBranchReloadKey] = React.useState(0)
      const [query, setQuery] = React.useState('')
      const [switching, setSwitching] = React.useState(null)
      const [actionError, setActionError] = React.useState(null)
      const [collapsed, setCollapsed] = React.useState({})
      const [creating, setCreating] = React.useState(false)
      const [branchAnchor, setBranchAnchor] = React.useState(null)
      const [selectedServer, setSelectedServer] = React.useState(null)
      const [serverMenu, setServerMenu] = React.useState(null)
      const [servers, setServers] = React.useState([])
      const [serversStatus, setServersStatus] = React.useState('idle')
      const [serversError, setServersError] = React.useState(null)
      const [serverBusy, setServerBusy] = React.useState(null)

      React.useEffect(() => {
        if (!sessionId) {
          setStatus('idle')
          setRepositories([])
          setLoadError(null)
          return
        }
        const controller = new AbortController()
        let cancelled = false
        setStatus(previous => (repositories.length > 0 ? previous : 'loading'))
        callHost('state', { sessionId }, controller.signal)
          .then(result => {
            if (cancelled) return
            if (result && result.ok) {
              setRepositories(readRepositories(result.value))
              setLoadError(null)
              setStatus('ready')
            } else {
              setLoadError(result?.error ?? { message: 'The Host returned no result.' })
              setStatus(repositories.length > 0 ? 'ready' : 'error')
            }
          })
          .catch(error => {
            if (cancelled || isAbortError(error)) return
            setLoadError({ message: errorMessage(error) })
            setStatus(repositories.length > 0 ? 'ready' : 'error')
          })
        return () => {
          cancelled = true
          controller.abort()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [sessionId, reloadKey, callHost])

      React.useEffect(() => {
        if (!sessionId) return
        let cancelled = false
        callRemoteServers('selected', { sessionId })
          .then(value => {
            if (!cancelled) setSelectedServer(value?.selection ?? null)
          })
          .catch(() => {})
        return () => {
          cancelled = true
        }
      }, [sessionId])

      React.useEffect(() => {
        if (!openRoot) {
          setBranches({ status: 'idle', list: [], error: null })
          setQuery('')
          return
        }
        const controller = new AbortController()
        let cancelled = false
        setBranches({ status: 'loading', list: [], error: null })
        setActionError(null)
        setQuery('')
        callHost('branches', { sessionId, root: openRoot }, controller.signal)
          .then(result => {
            if (cancelled) return
            if (result && result.ok) {
              const list = Array.isArray(result.value?.branches)
                ? result.value.branches.filter(name => typeof name === 'string')
                : []
              setBranches({ status: 'ready', list, error: null })
            } else {
              setBranches({ status: 'error', list: [], error: result?.error ?? { message: 'The Host returned no result.' } })
            }
          })
          .catch(error => {
            if (cancelled || isAbortError(error)) return
            setBranches({ status: 'error', list: [], error: { message: errorMessage(error) } })
          })
        return () => {
          cancelled = true
          controller.abort()
        }
      }, [openRoot, branchReloadKey, sessionId, callHost])

      const toggle = React.useCallback((repository, event) => {
        setActionError(null)
        const rect = event?.currentTarget?.getBoundingClientRect?.() ?? null
        setBranchAnchor(rect)
        setOpenRoot(current => (current === repository.root ? null : repository.root))
      }, [])

      const toggleCollapsed = React.useCallback(root => {
        setCollapsed(current => ({ ...current, [root]: !current[root] }))
      }, [])

      const openServerMenu = React.useCallback(
        async event => {
          if (serverMenu) {
            setServerMenu(null)
            return
          }
          const rect = event?.currentTarget?.getBoundingClientRect?.() ?? null
          setServerMenu({ rect })
          setServersStatus('loading')
          setServersError(null)
          try {
            const [state, selected] = await Promise.all([
              callRemoteServers('state'),
              sessionId ? callRemoteServers('selected', { sessionId }).catch(() => null) : Promise.resolve(null),
            ])
            setServers(Array.isArray(state?.servers) ? state.servers : [])
            setSelectedServer(selected?.selection ?? null)
            setServersStatus('ready')
          } catch (error) {
            setServersError({ message: errorMessage(error) })
            setServersStatus('error')
          }
        },
        [serverMenu, sessionId],
      )

      const selectServer = React.useCallback(
        async serverId => {
          if (!sessionId) return
          setServerBusy(serverId)
          setServersError(null)
          try {
            const value = await callRemoteServers('select', { sessionId, serverId })
            setSelectedServer(value?.selection ?? null)
            setServerMenu(null)
          } catch (error) {
            setServersError({ message: errorMessage(error) })
          } finally {
            setServerBusy(null)
          }
        },
        [sessionId],
      )

      const choose = React.useCallback(
        async branch => {
          if (!openRoot || switching !== null) return
          setActionError(null)
          setSwitching(branch)
          try {
            const result = await callHost('checkout', { sessionId, root: openRoot, branch })
            if (result && result.ok) {
              setRepositories(readRepositories(result.value))
              setStatus('ready')
              setSwitching(null)
              setOpenRoot(null)
            } else {
              setActionError(result?.error ?? { message: 'The Host returned no result.' })
              setSwitching(null)
            }
          } catch (error) {
            setActionError({ message: errorMessage(error) })
            setSwitching(null)
          }
        },
        [openRoot, switching, callHost, sessionId],
      )

      const createBranch = React.useCallback(
        async nameArg => {
          const name = typeof nameArg === 'string' ? nameArg.trim() : ''
          if (!openRoot || creating || name.length === 0) return
          setCreating(true)
          setActionError(null)
          try {
            const result = await callHost('createBranch', { sessionId, root: openRoot, name })
            if (result && result.ok) {
              setRepositories(readRepositories(result.value))
              setStatus('ready')
              setOpenRoot(null)
            } else {
              setActionError(result?.error ?? { message: 'The Host returned no result.' })
            }
          } catch (error) {
            setActionError({ message: errorMessage(error) })
          } finally {
            setCreating(false)
          }
        },
        [openRoot, creating, callHost, sessionId],
      )

      const filtered = React.useMemo(() => {
        const value = query.trim().toLowerCase()
        if (!value) return branches.list
        return branches.list.filter(name => name.toLowerCase().includes(value))
      }, [branches.list, query])

      const header = h(
        'div',
        { className: 'gbs-tab-head' },
        h('span', { className: 'gbs-tab-title' }, t('panelTitle')),
        h(
          'button',
          {
            type: 'button',
            className: 'gbs-tab-refresh',
            title: t('refreshBranches'),
            'aria-label': t('refreshBranches'),
            onClick: () => setReloadKey(key => key + 1),
          },
          h(RefreshIcon),
        ),
      )

      let body
      if (status === 'error' && repositories.length === 0) {
        body = h(
          'div',
          { className: 'gbs-tab-list' },
          h('div', { className: 'gbs-tab-error', role: 'alert' }, t('unavailableHint', { message: truncateText(errorMessage(loadError), 240) })),
          h(
            'div',
            { className: 'gbs-tab-search' },
            h('button', { type: 'button', className: 'gbs-tab-retry', onClick: () => setReloadKey(key => key + 1) }, t('retryHint')),
          ),
        )
      } else if (status === 'loading' && repositories.length === 0) {
        body = h('div', { className: 'gbs-tab-note' }, t('loadingBranches'))
      } else if (repositories.length === 0) {
        body = h('div', { className: 'gbs-tab-empty' }, t('noRepositories'))
      } else {
        body = h(
          'div',
          { className: 'gbs-tab-list' },
          repositories.map(repository => {
            const open = openRoot === repository.root
            const collapsedRepo = collapsed[repository.root] === true
            const label = repository.branch
              ? repository.branch
              : repository.head
                ? t('detachedShort', { hash: repository.head })
                : t('noCommitsShort')
            const full = repository.branch
              ? repository.branch
              : repository.head
                ? t('detachedHead', { hash: repository.head })
                : t('noCommits')
            const changes = repository.changes
            let changeNode
            if (!changes) {
              changeNode = h('span', { key: 'unknown', className: 'gbs-row-muted' }, t('changesUnavailable'))
            } else if (changes.added > 0 || changes.deleted > 0) {
              changeNode = [
                h('span', { key: 'add', className: 'gbs-changes-add' }, `+${changes.added}`),
                h('span', { key: 'del', className: 'gbs-changes-del' }, `-${changes.deleted}`),
              ]
            } else if (changes.untracked > 0) {
              changeNode = h('span', { key: 'untracked', className: 'gbs-row-muted' }, t('untracked', { count: changes.untracked }))
            } else if (changes.dirty) {
              changeNode = h('span', { key: 'changed', className: 'gbs-row-muted' }, t('changed'))
            } else {
              changeNode = h('span', { key: 'clean', className: 'gbs-row-muted' }, t('noChanges'))
            }
            return h(
              'section',
              { className: 'gbs-ws', key: repository.root },
              h(
                'button',
                {
                  type: 'button',
                  className: 'gbs-ws-head' + (collapsedRepo ? ' is-collapsed' : ''),
                  'aria-expanded': collapsedRepo ? 'false' : 'true',
                  title: repository.path,
                  onClick: () => toggleCollapsed(repository.root),
                },
                h('span', { className: 'gbs-ws-name' }, repository.name),
                h(Chevron),
              ),
              collapsedRepo
                ? null
                : h(
                    'div',
                    { className: 'gbs-ws-rows' },
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'gbs-row is-action',
                        title: t('changesTabTitle'),
                        onClick: () => {
                          if (typeof props.openChanges === 'function') props.openChanges(repository.root, 'changes', sessionId)
                        },
                      },
                      h('span', { className: 'gbs-row-icon' }, h(DiffIcon)),
                      h('span', { className: 'gbs-row-text' }, changeNode),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'gbs-row is-action',
                        title: t('serversTitle'),
                        'data-server-anchor': 'true',
                        onClick: openServerMenu,
                      },
                      h('span', { className: 'gbs-row-icon' }, h(MonitorIcon)),
                      h('span', { className: 'gbs-row-text' }, selectedServer?.label ?? t('local')),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'gbs-row gbs-branch-row' + (open ? ' is-open' : ''),
                        title: full,
                        'aria-haspopup': 'dialog',
                        'aria-expanded': open ? 'true' : 'false',
                        'aria-label': t('switchBranchFor', { repo: repository.name, branch: full }),
                        'data-branch-anchor': 'true',
                        onClick: event => toggle(repository, event),
                      },
                      h('span', { className: 'gbs-row-icon' }, h(BranchGlyph, { size: 16 })),
                      h('span', { className: 'gbs-row-text' }, label),
                      h(Chevron),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'gbs-row is-action',
                        title: t('commitOrPush'),
                        onClick: () => {
                          if (typeof props.openChanges === 'function') props.openChanges(repository.root, 'commit', sessionId)
                        },
                      },
                      h('span', { className: 'gbs-row-icon' }, h(CommitIcon)),
                      h('span', { className: 'gbs-row-text' }, t('commitOrPush')),
                    ),
                  ),
            )
          }),
        )
      }

      return h(
        'div',
        { className: 'gbs-tab' },
        h('style', { key: 'gbs-tab-style' }, TAB_CSS),
        header,
        body,
        serverMenu
          ? h(RemoteServerMenu, {
              anchor: serverMenu.rect,
              t,
              servers,
              status: serversStatus,
              error: serversError,
              selected: selectedServer,
              busy: serverBusy,
              onSelect: selectServer,
              onClose: () => setServerMenu(null),
            })
          : null,
        openRoot
          ? h(BranchPicker, {
              anchor: branchAnchor,
              t,
              branches: branches.list,
              status: branches.status,
              error: branches.error,
              switching,
              current: repositories.find(repository => repository.root === openRoot)?.branch ?? null,
              actionError,
              creating,
              onChoose: choose,
              onCreate: createBranch,
              onRetry: () => setBranchReloadKey(key => key + 1),
              onClose: () => setOpenRoot(null),
            })
          : null,
      )
    }

    function readCurrentSessionId() {
      try {
        const raw = window.localStorage.getItem('dsh.sessions.current')
        if (!raw) return undefined
        const parsed = JSON.parse(raw)
        const id = parsed?.sessionId
        return typeof id === 'string' && id.length > 0 ? id : undefined
      } catch {
        return undefined
      }
    }

    function useCurrentSessionId() {
      const [sessionId, setSessionId] = React.useState(readCurrentSessionId)
      React.useEffect(() => {
        const update = () =>
          setSessionId(previous => {
            const next = readCurrentSessionId()
            return next === previous ? previous : next
          })
        update()
        const timer = window.setInterval(update, 1000)
        window.addEventListener('focus', update)
        return () => {
          window.clearInterval(timer)
          window.removeEventListener('focus', update)
        }
      }, [])
      return sessionId
    }

    function BranchBody(props) {
      const currentSessionId = useCurrentSessionId()
      const sessionId =
        typeof props.sessionId === 'string' && props.sessionId.length > 0 ? props.sessionId : currentSessionId
      return h(BranchSidebarTab, { ...props, sessionId, callHost: props.callHost, t: props.t })
    }

    const CHANGES_ID = '@local/git-branch-switcher/changes'
    const CHANGES_KIND = 'git-branch-changes'
    let pendingChangesTarget = null
    const CHANGES_CSS = `
      .gbs-changes { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--dsw-alias-label-primary); font-size: 12px; }
      .gbs-changes-head { display: flex; align-items: center; gap: 8px; padding: 10px 12px 6px; flex: none; }
      .gbs-changes-title { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
      .gbs-changes-repo { font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-changes-branch { font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-changes-refresh { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer; }
      .gbs-changes-refresh:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .gbs-changes-scroll { flex: 1; min-height: 0; overflow: auto; padding: 0 10px 8px; }
      .gbs-group { margin-top: 10px; }
      .gbs-group-head { display: flex; align-items: center; gap: 6px; padding: 3px 4px 4px; color: var(--dsw-alias-label-tertiary); font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; }
      .gbs-group-head button { margin-left: auto; border: 0; background: transparent; color: var(--dsw-alias-label-tertiary); font: inherit; font-size: 11px; cursor: pointer; }
      .gbs-group-head button:hover { color: var(--dsw-alias-label-primary); }
      .gbs-file { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 28px; padding: 4px 6px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
      .gbs-file:hover { background: var(--dsw-alias-interactive-bg-hover); }
      .gbs-file.is-active { background: var(--dsw-alias-interactive-bg-active); }
      .gbs-file-code { flex: none; width: 22px; text-align: center; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10px; color: var(--dsw-alias-label-tertiary); }
      .gbs-file-path { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-file-action { flex: none; width: 22px; height: 22px; padding: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 5px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; line-height: 1; cursor: pointer; }
      .gbs-file-action:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
      .gbs-diff { margin: 8px 0 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
      .gbs-diff-head { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 11px; }
      .gbs-diff-head span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gbs-diff-head button { border: 0; background: transparent; color: var(--dsw-alias-label-tertiary); font: inherit; cursor: pointer; }
      .gbs-diff pre { margin: 0; padding: 8px; max-height: 260px; overflow: auto; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
      .gbs-diff-line { min-height: 1.5em; }
      .gbs-diff-line.add { color: var(--dsw-alias-state-success-primary, #2f9e5f); }
      .gbs-diff-line.del { color: var(--dsw-alias-state-error-primary, #d9534f); }
      .gbs-diff-line.hunk { color: var(--dsw-alias-label-tertiary); }
      .gbs-commit { flex: none; display: flex; flex-direction: column; gap: 6px; padding: 8px 12px 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
      .gbs-commit textarea { width: 100%; box-sizing: border-box; min-height: 54px; resize: vertical; padding: 7px 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 7px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; outline: none; }
      .gbs-commit textarea:focus { border-color: var(--dsw-alias-brand-primary); }
      .gbs-commit-actions { display: flex; align-items: center; gap: 8px; }
      .gbs-commit-state { flex: 1; min-width: 0; color: var(--dsw-alias-label-tertiary); font-size: 11px; }
      .gbs-btn { height: 26px; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 7px; font: inherit; font-size: 12px; cursor: pointer; }
      .gbs-btn.secondary { background: transparent; color: var(--dsw-alias-label-secondary); }
      .gbs-btn.primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-on-brand, #fff); }
      .gbs-btn:disabled { opacity: .5; cursor: default; }
      .gbs-changes-error { margin: 4px 0; padding: 6px 8px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-error); white-space: pre-wrap; word-break: break-word; max-height: 120px; overflow: auto; }
      .gbs-changes-note { padding: 8px; color: var(--dsw-alias-label-tertiary); }
      .gbs-changes-empty { padding: 28px 16px; color: var(--dsw-alias-label-tertiary); text-align: center; line-height: 1.55; }
      .gbs-changes-notice { color: var(--dsw-alias-state-success-primary, #2f9e5f); font-size: 11px; padding: 4px 0; }
      .gbs-diff-file { border-bottom: 1px solid var(--dsw-alias-border-l1); }
      .gbs-diff-file-head { display: flex; align-items: center; gap: 8px; padding: 6px 8px; background: var(--dsw-alias-bg-layer-2); position: sticky; top: 0; z-index: 1; }
      .gbs-diff-file-name { font-size: 12px; font-weight: 600; white-space: nowrap; }
      .gbs-diff-file-path { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-tertiary); font-size: 11px; }
      .gbs-diff-stats { flex: none; display: flex; gap: 4px; font-size: 11px; }
      .gbs-diff-add { color: var(--dsw-alias-state-success-primary, #2f9e5f); }
      .gbs-diff-del { color: var(--dsw-alias-state-error-primary, #d9534f); }
      .gbs-diff-check { flex: none; width: 14px; height: 14px; margin: 0; accent-color: var(--dsw-alias-brand-primary); cursor: pointer; }
      .gbs-diff-note { padding: 8px; color: var(--dsw-alias-label-tertiary); }
      .gbs-diff-error { padding: 8px; color: var(--dsw-alias-label-error); white-space: pre-wrap; word-break: break-word; }
      .gbs-diff-body { max-height: 420px; overflow: auto; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; line-height: 1.55; background: var(--dsw-alias-bg-base); }
      .gbs-diff-hunk { padding: 4px 8px; color: var(--dsw-alias-label-tertiary); background: var(--dsw-alias-bg-layer-1); border-top: 1px solid var(--dsw-alias-border-l1); border-bottom: 1px solid var(--dsw-alias-border-l1); }
      .gbs-diff-row { display: grid; grid-template-columns: 44px 44px 16px minmax(0, 1fr); min-height: 1.55em; }
      .gbs-diff-num { text-align: right; padding-right: 6px; color: var(--dsw-alias-label-tertiary); user-select: none; }
      .gbs-diff-mark { text-align: center; color: var(--dsw-alias-label-tertiary); user-select: none; }
      .gbs-diff-code { white-space: pre-wrap; word-break: break-word; padding-right: 8px; color: var(--dsw-alias-label-primary); }
      .gbs-diff-row.add { background: rgba(47, 158, 95, .10); }
      .gbs-diff-row.add .gbs-diff-code { color: var(--dsw-alias-state-success-primary, #2f9e5f); }
      .gbs-diff-row.del { background: rgba(217, 83, 79, .10); }
      .gbs-diff-row.del .gbs-diff-code { color: var(--dsw-alias-state-error-primary, #d9534f); }
      .gbs-diff-meta { padding: 2px 8px; color: var(--dsw-alias-label-tertiary); }
    `

    function buildDiffRows(diff, mode) {
      if (!diff || typeof diff.diff !== 'string' || diff.diff.length === 0) {
        return { rows: [], added: 0, removed: 0 }
      }
      const text = diff.diff.replace(/\r\n?/g, '\n')
      if (mode === 'untracked') {
        const rows = text.split('\n').map((line, index) => ({ type: 'add', old: null, new: index + 1, text: line }))
        return { rows, added: rows.length, removed: 0 }
      }
      const rows = []
      let oldNo = 0
      let newNo = 0
      let added = 0
      let removed = 0
      for (const line of text.split('\n')) {
        if (
          line.startsWith('diff --git ') ||
          line.startsWith('index ') ||
          line.startsWith('--- ') ||
          line.startsWith('+++ ')
        ) {
          continue
        }
        const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
        if (hunk) {
          oldNo = Number(hunk[1])
          newNo = Number(hunk[2])
          rows.push({ type: 'hunk', text: line })
          continue
        }
        if (line.startsWith('\\')) {
          rows.push({ type: 'meta', text: line })
          continue
        }
        if (line.startsWith('+')) {
          rows.push({ type: 'add', old: null, new: newNo, text: line.slice(1) })
          newNo += 1
          added += 1
          continue
        }
        if (line.startsWith('-')) {
          rows.push({ type: 'del', old: oldNo, new: null, text: line.slice(1) })
          oldNo += 1
          removed += 1
          continue
        }
        if (line.length === 0) continue
        rows.push({ type: 'ctx', old: oldNo, new: newNo, text: line.slice(1) })
        oldNo += 1
        newNo += 1
      }
      return { rows, added, removed }
    }

    function DiffBlock(props) {
      const { t, sessionId, root, file, mode, callHost, busy, revision, onStage } = props
      const [status, setStatus] = React.useState('loading')
      const [diff, setDiff] = React.useState(null)
      const [error, setError] = React.useState(null)

      React.useEffect(() => {
        if (!sessionId || !root) {
          setStatus('idle')
          return
        }
        const controller = new AbortController()
        let cancelled = false
        setStatus('loading')
        setError(null)
        setDiff(null)
        callHost('diff', { sessionId, root, path: file.path, mode }, controller.signal)
          .then(result => {
            if (cancelled) return
            if (result && result.ok) {
              setDiff(result.value)
              setStatus('ready')
            } else {
              setError(result?.error ?? { message: 'The Host returned no result.' })
              setStatus('error')
            }
          })
          .catch(caught => {
            if (cancelled || isAbortError(caught)) return
            setError({ message: errorMessage(caught) })
            setStatus('error')
          })
        return () => {
          cancelled = true
          controller.abort()
        }
      }, [sessionId, root, file.path, mode, callHost, revision])

      const parsed = React.useMemo(() => buildDiffRows(diff, mode), [diff, mode])
      const name = file.path.split('/').filter(Boolean).pop() ?? file.path
      const checked = mode === 'staged'

      return h(
        'div',
        { className: 'gbs-diff-file' },
        h(
          'div',
          { className: 'gbs-diff-file-head' },
          h('span', { className: 'gbs-file-code' }, (typeof file.code === 'string' ? file.code : '').trim() || '?'),
          h('span', { className: 'gbs-diff-file-name' }, name),
          h('span', { className: 'gbs-diff-file-path', title: file.path }, file.path),
          status === 'ready'
            ? h(
                'span',
                { className: 'gbs-diff-stats' },
                h('span', { className: 'gbs-diff-add' }, `+${parsed.added}`),
                h('span', { className: 'gbs-diff-del' }, `-${parsed.removed}`),
              )
            : h('span', { className: 'gbs-diff-stats' }, '—'),
          h('input', {
            type: 'checkbox',
            className: 'gbs-diff-check',
            checked,
            disabled: busy,
            onChange: () => onStage(file, checked ? 'unstage' : 'stage'),
            'aria-label': checked ? t('unstage') : t('stage'),
          }),
        ),
        status === 'loading'
          ? h('div', { className: 'gbs-diff-note' }, t('loadingBranches'))
          : status === 'error'
            ? h('div', { className: 'gbs-diff-error' }, t('diffFailed', { message: truncateText(errorMessage(error), 200) }))
            : diff?.binary
              ? h('div', { className: 'gbs-diff-note' }, t('diffBinary'))
              : parsed.rows.length === 0
                ? h('div', { className: 'gbs-diff-note' }, t('diffEmpty'))
                : h(
                    'div',
                    { className: 'gbs-diff-body' },
                    parsed.rows.map((row, index) =>
                      row.type === 'hunk'
                        ? h('div', { className: 'gbs-diff-hunk', key: index }, row.text)
                        : row.type === 'meta'
                          ? h('div', { className: 'gbs-diff-meta', key: index }, row.text)
                          : h(
                              'div',
                              { className: 'gbs-diff-row ' + row.type, key: index },
                              h('span', { className: 'gbs-diff-num' }, row.old ?? ''),
                              h('span', { className: 'gbs-diff-num' }, row.new ?? ''),
                              h('span', { className: 'gbs-diff-mark' }, row.type === 'add' ? '+' : row.type === 'del' ? '-' : ' '),
                              h('span', { className: 'gbs-diff-code' }, row.text.length > 0 ? row.text : ' '),
                            ),
                    ),
                  ),
      )
    }

    function ChangesBody(props) {
      const t = typeof props.t === 'function' ? props.t : (key) => key
      const params = props.tab?.navigation?.params ?? pendingChangesTarget
      const root = typeof params?.root === 'string' ? params.root : undefined
      const currentSessionId = useCurrentSessionId()
      const sessionId =
        typeof params?.sessionId === 'string' && params.sessionId.length > 0 ? params.sessionId : currentSessionId
      const initialMode = typeof params?.mode === 'string' ? params.mode : 'changes'
      const callHost = props.callHost
      const [changes, setChanges] = React.useState(null)
      const [status, setStatus] = React.useState('idle')
      const [error, setError] = React.useState(null)
      const [reloadKey, setReloadKey] = React.useState(0)
      const [message, setMessage] = React.useState('')
      const [busy, setBusy] = React.useState(null)
      const [actionError, setActionError] = React.useState(null)
      const [notice, setNotice] = React.useState(null)

      React.useEffect(() => {
        if (!sessionId || !root) {
          setStatus('idle')
          setChanges(null)
          return
        }
        const controller = new AbortController()
        let cancelled = false
        setStatus('loading')
        setError(null)
        callHost('changes', { sessionId, root }, controller.signal)
          .then(result => {
            if (cancelled) return
            if (result && result.ok) {
              setChanges(result.value)
              setStatus('ready')
            } else {
              setError(result?.error ?? { message: 'The Host returned no result.' })
              setStatus('error')
            }
          })
          .catch(caught => {
            if (cancelled || isAbortError(caught)) return
            setError({ message: errorMessage(caught) })
            setStatus('error')
          })
        return () => {
          cancelled = true
          controller.abort()
        }
      }, [sessionId, root, reloadKey, callHost])

      const files = Array.isArray(changes?.files) ? changes.files : []
      const staged = files.filter(file => file.staged)
      const unstaged = files.filter(file => file.unstaged)
      const untracked = files.filter(file => file.untracked)
      const repoName = (changes?.root ?? root ?? '').split('/').filter(Boolean).pop() ?? ''
      const branch = changes?.branch ?? ''

      const stageFiles = async (list, action) => {
        if (!sessionId || !root || list.length === 0) return
        setBusy(action)
        setActionError(null)
        setNotice(null)
        try {
          const result = await callHost(action, { sessionId, root, files: list.map(file => file.path) })
          if (result && result.ok) {
            setChanges(result.value)
          } else {
            setActionError(result?.error ?? { message: 'The Host returned no result.' })
          }
        } catch (caught) {
          setActionError({ message: errorMessage(caught) })
        } finally {
          setBusy(null)
        }
      }

      const commit = async () => {
        if (!sessionId || !root || busy !== null || message.trim().length === 0 || staged.length === 0) return
        setBusy('commit')
        setActionError(null)
        setNotice(null)
        try {
          const result = await callHost('commit', { sessionId, root, message: message.trim() })
          if (result && result.ok) {
            setChanges(result.value.changes)
            setMessage('')
            setNotice(t('committed'))
          } else {
            setActionError(result?.error ?? { message: 'The Host returned no result.' })
          }
        } catch (caught) {
          setActionError({ message: errorMessage(caught) })
        } finally {
          setBusy(null)
        }
      }

      const push = async () => {
        if (!sessionId || !root || busy !== null) return
        setBusy('push')
        setActionError(null)
        setNotice(null)
        try {
          const result = await callHost('push', { sessionId, root })
          if (result && result.ok) setNotice(t('pushed'))
          else setActionError(result?.error ?? { message: 'The Host returned no result.' })
        } catch (caught) {
          setActionError({ message: errorMessage(caught) })
        } finally {
          setBusy(null)
        }
      }

      const group = (label, list, groupMode) => {
        if (list.length === 0) return null
        const action = groupMode === 'staged' ? 'unstage' : 'stage'
        return h(
          'div',
          { className: 'gbs-group', key: groupMode },
          h(
            'div',
            { className: 'gbs-group-head' },
            h('span', {}, label),
            h(
              'button',
              { type: 'button', onClick: () => stageFiles(list, action) },
              action === 'stage' ? t('stageAll') : t('unstageAll'),
            ),
          ),
          list.map(file =>
            h(DiffBlock, {
              key: groupMode + ':' + file.path,
              t,
              sessionId,
              root,
              file,
              mode: groupMode,
              callHost,
              busy: busy !== null,
              revision: changes,
              onStage: (target, act) => stageFiles([target], act),
            }),
          ),
        )
      }

      return h(
        'div',
        { className: 'gbs-changes' },
        h('style', { key: 'gbs-changes-style' }, CHANGES_CSS),
        h(
          'div',
          { className: 'gbs-changes-head' },
          h(
            'div',
            { className: 'gbs-changes-title' },
            h('span', { className: 'gbs-changes-repo' }, repoName || t('changesTabTitle')),
            h('span', { className: 'gbs-changes-branch' }, branch),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'gbs-changes-refresh',
              title: t('refreshBranches'),
              'aria-label': t('refreshBranches'),
              onClick: () => setReloadKey(key => key + 1),
            },
            h(RefreshIcon),
          ),
        ),
        h(
          'div',
          { className: 'gbs-changes-scroll' },
          status === 'error'
            ? h('div', { className: 'gbs-changes-error' }, t('unavailableHint', { message: truncateText(errorMessage(error), 240) }))
            : status === 'loading' && changes === null
              ? h('div', { className: 'gbs-changes-note' }, t('loadingBranches'))
              : changes === null
                ? h('div', { className: 'gbs-changes-note' }, t('selectFile'))
                : h(
                    'div',
                    {},
                    group(t('stagedGroup'), staged, 'staged'),
                    group(t('changesGroup'), unstaged, 'unstaged'),
                    group(t('untrackedGroup'), untracked, 'untracked'),
                    files.length === 0 ? h('div', { className: 'gbs-changes-empty' }, t('noWorkingChanges')) : null,
                  ),
          notice ? h('div', { className: 'gbs-changes-notice' }, notice) : null,
          actionError ? h('div', { className: 'gbs-changes-error' }, truncateText(errorMessage(actionError), 300)) : null,
        ),
        h(
          'div',
          { className: 'gbs-commit' },
          h('textarea', {
            value: message,
            placeholder: t('commitMessage'),
            autoFocus: initialMode === 'commit',
            onChange: event => setMessage(event.target.value),
          }),
          h(
            'div',
            { className: 'gbs-commit-actions' },
            h('span', { className: 'gbs-commit-state' }, staged.length > 0 ? t('stagedCount', { count: staged.length }) : t('noStaged')),
            h(
              'button',
              { type: 'button', className: 'gbs-btn secondary', disabled: busy !== null, onClick: push },
              busy === 'push' ? t('pushing') : t('push'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'gbs-btn primary',
                disabled: busy !== null || message.trim().length === 0 || staged.length === 0,
                onClick: commit,
              },
              busy === 'commit' ? t('committing') : t('commit'),
            ),
          ),
        ),
      )
    }

    return {
      inject: ['connection', 'locale', 'slots', 'sidebarRightTabs', 'sidebarRight'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'git-branch-switcher: dictionaries')
        const callHost = (endpoint, payload, signal) =>
          ctx.connection.rpc.call(CHANNEL, `${ENDPOINT_PREFIX}/${endpoint}`, payload, signal)
        const boundT =
          typeof ctx.locale.bind === 'function'
            ? ctx.locale.bind(NS)
            : (key, params) => {
                const template = dictionaries.en[key] ?? key
                if (!params) return template
                return template.replace(/\{(\w+)\}/g, (match, name) => String(params[name] ?? match))
              }

        const openChanges = (root, mode, sessionId) => {
          pendingChangesTarget = { root, mode, sessionId }
          try {
            ctx.sidebarRight.openTab(CHANGES_KIND, { params: pendingChangesTarget })
          } catch {
            // Opening can fail when the right sidebar is not mounted; leave it.
          }
        }

        const TAB_TYPE_ID = '@local/git-branch-switcher'

        ctx.effect(
          () =>
            ctx.sidebarRightTabs.register({
              id: TAB_TYPE_ID,
              kind: 'git-branches',
              title: () => boundT('panelTitle'),
              guide: [
                {
                  id: 'branches',
                  order: -50,
                  title: () => boundT('panelTitle'),
                  description: () => boundT('panelSubtitle'),
                  icon: props => h(BranchGlyph, { size: props?.size ?? 20 }),
                },
              ],
            }),
          'git-branch-switcher: native right sidebar tab',
        )

        ctx.effect(
          () =>
            ctx.sidebarRightTabs.register({
              id: CHANGES_ID,
              kind: CHANGES_KIND,
              title: () => boundT('changesTabTitle'),
            }),
          'git-branch-switcher: changes tab',
        )

        ctx.slots.inject('sidebar.right.pane.tab', () =>
          ctx.slots.register(
            { name: 'sidebar.right.pane.tab', key: TAB_TYPE_ID },
            props => h(BranchBody, { ...props, callHost, t: boundT, openChanges }),
          ),
        )

        ctx.slots.inject('sidebar.right.pane.tab', () =>
          ctx.slots.register(
            { name: 'sidebar.right.pane.tab', key: CHANGES_ID },
            props => h(ChangesBody, { ...props, callHost, t: boundT }),
          ),
        )
      },
    }
  },
})
