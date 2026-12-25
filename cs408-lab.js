'use strict';

/**
 * Offline Interactive 408 Mechanism Stepper Lab (Reading Studio PWA v24)
 * - 100% deterministic rule-based simulations across 8 core 408 mechanisms + boundary cases
 * - Supports Prev / Next / Reset / Predict-before-Reveal / Static Step-Table Fallback
 * - Public-safe standard CS pedagogy only; works identically online and via file:// standalone HTML
 */
(() => {
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ============================================================================
   * 1. Deterministic Simulation Engines (8 Core 408 Labs + Boundary Scenarios)
   * ========================================================================== */

  // (a) DS05: Headless Circular Linked List — Delete Head Node & Single-Node Boundary
  function simCircularList(preset) {
    if (preset === 'single') {
      return [
        {
          title: '初始态：单结点无头结点循环链表',
          action: 'first 指向唯一结点 X，且 X->next == X',
          predictPrompt: '若要删除首结点 X，删除后 first 应该指向哪里？需要遍历找尾结点吗？',
          predictOptions: ['必须循环找前驱再改指针', '判断 first->next == first，直接释放 X 并置 first = NULL', '置 first = first->next 即可'],
          predictAnswer: 1,
          stateSummary: 'first = X | X->next = X | 结点数 = 1',
          detail: '单结点边界是循环链表最高频失分点：如果直接套用“找尾结点 rear”而不先判 first->next == first，随后执行 first = first->next 会让 first 仍指向刚被 free 的悬空地址 X！',
          codeLine: 'if (first == NULL) return false;\nif (first->next == first) { free(first); first = NULL; return true; }',
          svg: renderCllSvg(['X'], 0, -1, false),
        },
        {
          title: '边界命中：识别单结点循环自指',
          action: '检查条件 first->next == first → 为真（true）',
          predictPrompt: '此时能否先 free(first) 再读取 first->next？',
          predictOptions: ['可以', '绝对不行，须先完成条件判断或保存指针再 free'],
          predictAnswer: 1,
          stateSummary: 'first = X（待释放） | 分支：单结点路径',
          detail: '判断已在 free 之前完成；此时无需修改任何后继指针，直接准备释放 X。',
          codeLine: 'LNode *p = first; // p = X',
          svg: renderCllSvg(['X'], 0, 0, true),
        },
        {
          title: '终态：释放 X 且 first 置空',
          action: 'free(p); first = NULL;',
          predictPrompt: '删除后链表是否为空表且无悬空指针？',
          predictOptions: ['是，first == NULL，结点数 = 0', '否，仍残留自指环'],
          predictAnswer: 0,
          stateSummary: 'first = NULL | 结点数 = 0 | 无内存泄漏与悬空指针',
          detail: '核心边界结论：无头结点循环链表删首结点必须先判空表（first==NULL），再判单结点（first->next==first），最后才走多结点改尾指针路径。',
          codeLine: 'free(p); first = NULL; // O(1)',
          svg: renderCllSvg([], -1, -1, false),
        },
      ];
    }

    // Default: 3-node list first -> X -> Y -> Z -> X
    return [
      {
        title: '初始态：3 结点无头结点循环链表',
        action: 'first -> X -> Y -> Z -> X（首尾成环，无头结点）',
        predictPrompt: '只有首指针 first（无尾指针）时，删掉首结点 X 为什么不能 O(1) 完成？',
        predictOptions: ['因为必须找到尾结点 Z，把 Z->next 从 X 改成 Y', '因为 Y 找不到 Z'],
        predictAnswer: 0,
        stateSummary: 'first = X | 环：X -> Y -> Z -> X | rear = 未定位',
        detail: '尾结点 Z 的 next 仍指向 X；若不先定位 Z 并更新 Z->next = Y，释放 X 后循环链断裂且产生悬空指针。',
        codeLine: 'LNode *p = first, *rear = first;',
        svg: renderCllSvg(['X', 'Y', 'Z'], 0, 0, false, 'rear'),
      },
      {
        title: '定位尾结点：rear 从 X 走到 Y',
        action: '检查 rear->next (Y) != first (X)，推进 rear = rear->next',
        predictPrompt: '此时 rear 在 Y，循环条件 rear->next != first 还成立吗？',
        predictOptions: ['成立，因为 Y->next == Z != X', '不成立，已经到尾结点'],
        predictAnswer: 0,
        stateSummary: 'first = X | p = X | rear = Y | rear->next = Z',
        detail: '循环不变量：在退出 while 前，rear 尚未指向尾结点，始终满足 rear 指向环中有效结点。',
        codeLine: 'while (rear->next != first) rear = rear->next; // rear = Y',
        svg: renderCllSvg(['X', 'Y', 'Z'], 0, 1, false, 'rear'),
      },
      {
        title: '找到尾结点 Z：循环终止',
        action: 'rear 移动到 Z，此时 rear->next == X == first，跳出 while',
        predictPrompt: '接下来两条指针赋值语句的顺序：先改 first 还是先改 rear->next，或者必须先用 p 保存旧首结点？',
        predictOptions: ['已用 p = first 保存 X，因此先 first = p->next 再 rear->next = first 不会丢地址', '可以直接 free(first) 再让 first = first->next'],
        predictAnswer: 0,
        stateSummary: 'first = X | p = X | rear = Z | rear->next == first 成立',
        detail: '因为提前保存了 p = first，更新 first = p->next (=Y) 和 rear->next = first (=Y) 均安全且清晰。',
        codeLine: '// 退出 while：rear == Z, rear->next == X',
        svg: renderCllSvg(['X', 'Y', 'Z'], 0, 2, false, 'rear'),
      },
      {
        title: '重连头尾：first 移至 Y，Z->next 改指 Y',
        action: 'first = p->next (Y); rear->next = first (Y);',
        predictPrompt: '此时 X 还在环内吗？环是否已重新闭合？',
        predictOptions: ['X 已脱链，新环为 first -> Y -> Z -> Y', 'X 仍在环内'],
        predictAnswer: 0,
        stateSummary: 'first = Y | p = X (已脱链) | Z->next = Y',
        detail: '此时新循环链表 Y -> Z -> Y 已完整闭合，下一步即可安全释放孤立结点 p (X)。',
        codeLine: 'first = p->next; rear->next = first;',
        svg: renderCllSvg(['Y', 'Z'], 0, 1, false, 'rear', '已脱链待释放: X'),
      },
      {
        title: '终态：释放旧首结点 X',
        action: 'free(p);',
        predictPrompt: '若当初改用“仅维护尾指针 rear（不设头指针）”的循环链表，删首结点的时间复杂度是多少？',
        predictOptions: ['O(1)，因为首结点就是 rear->next', '仍是 O(n)'],
        predictAnswer: 0,
        stateSummary: 'first = Y | 新环：Y -> Z -> Y | 本法时间 O(n)，尾指针法 O(1)',
        detail: '时间复杂度 O(n)（遍历找尾结点），空间 O(1)。若数据结构改用尾指针 rear，则首结点即 rear->next，删首结点降至 O(1)。',
        codeLine: 'free(p); return true; // 完成，时间复杂度 O(n)',
        svg: renderCllSvg(['Y', 'Z'], 0, -1, false),
      },
    ];
  }

  function renderCllSvg(nodes, headIdx, markIdx, dying, markLabel, note) {
    const W = 520, H = 128;
    if (!nodes.length) {
      return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="空循环链表">
        <rect x="170" y="42" width="180" height="40" rx="8" fill="#eef5f3" stroke="#135D56" stroke-width="1.6"/>
        <text x="260" y="67" text-anchor="middle" font-size="14" font-weight="700" fill="#135D56">first = NULL (空表)</text>
      </svg>`;
    }
    const gap = 125;
    const startX = nodes.length === 1 ? 225 : nodes.length === 2 ? 155 : 95;
    const y = 52;
    let body = `<defs><marker id="cllArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="#204E7A"/></marker></defs>`;
    nodes.forEach((val, i) => {
      const x = startX + i * gap;
      const fill = (dying && i === markIdx) ? '#fdecec' : (i === markIdx ? '#fff4dc' : '#f4f8fc');
      const stroke = (dying && i === markIdx) ? '#b8322a' : '#204E7A';
      body += `<rect x="${x}" y="${y}" width="66" height="34" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>`;
      body += `<line x1="${x + 42}" y1="${y}" x2="${x + 42}" y2="${y + 34}" stroke="${stroke}" stroke-width="1.2"/>`;
      body += `<text x="${x + 21}" y="${y + 22}" text-anchor="middle" font-size="14" font-weight="700" fill="#162838">${esc(val)}</text>`;
      if (i === headIdx) {
        body += `<text x="${x + 21}" y="${y - 16}" text-anchor="middle" font-size="12" font-weight="700" fill="#135D56">first</text>`;
        body += `<line x1="${x + 21}" y1="${y - 11}" x2="${x + 21}" y2="${y - 2}" stroke="#135D56" stroke-width="1.6" marker-end="url(#cllArr)"/>`;
      }
      if (i === markIdx && markLabel) {
        body += `<text x="${x + 54}" y="${y - 16}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#9B4A2A">${esc(markLabel)}</text>`;
        body += `<line x1="${x + 54}" y1="${y - 11}" x2="${x + 54}" y2="${y - 2}" stroke="#9B4A2A" stroke-width="1.4" marker-end="url(#cllArr)"/>`;
      }
      if (i < nodes.length - 1) {
        body += `<line x1="${x + 66}" y1="${y + 17}" x2="${x + gap - 3}" y2="${y + 17}" stroke="#204E7A" stroke-width="1.6" marker-end="url(#cllArr)"/>`;
      }
    });
    // Loop back from last node to head node
    const lastX = startX + (nodes.length - 1) * gap + 54;
    const firstX = startX + 16;
    body += `<path d="M ${lastX} ${y + 34} L ${lastX} ${y + 58} L ${firstX} ${y + 58} L ${firstX} ${y + 37}" fill="none" stroke="#204E7A" stroke-width="1.6" marker-end="url(#cllArr)"/>`;
    if (note) {
      body += `<text x="${W - 14}" y="22" text-anchor="end" font-size="11.5" font-weight="700" fill="#b8322a">${esc(note)}</text>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="循环链表状态图">${body}</svg>`;
  }

  // (b) DS05-DS06: Stack Sequence (OI / IIOIOO) & Circular Queue Empty/Full
  function simStackQueue(preset) {
    if (preset === 'stack_oi' || preset === 'stack_iioioo') {
      const seq = preset === 'stack_oi' ? 'OI' : 'IIOIOO';
      const steps = [];
      const st = [];
      let nextElem = 1;
      steps.push({
        title: `初始态：空栈，待校验序列 "${seq}"`,
        action: '初始栈空（top = -1），入栈元素依次为 e1, e2, ...',
        predictPrompt: `即将执行第 1 步操作 "${seq[0]}"，空栈状态下合法吗？`,
        predictOptions: ['合法，操作后栈深正常', '非法，发生空栈下溢（Underflow）'],
        predictAnswer: seq[0] === 'O' ? 1 : 0,
        stateSummary: `栈底→栈顶：[空] | 栈深 = 0 | 已处理：0/${seq.length}`,
        detail: '栈操作序列合法的充要条件：① 任意前缀中 I 的个数 ≥ O 的个数（绝不空栈出栈）；② 若题目要求终态为空，则总 I 数 == 总 O 数。',
        codeLine: `top = -1; // seq = "${seq}"`,
        svg: renderStackSvg([], '准备执行'),
      });
      let failed = false;
      for (let i = 0; i < seq.length; i++) {
        const ch = seq[i];
        const nextCh = seq[i + 1];
        if (ch === 'I') {
          const item = `e${nextElem++}`;
          st.push(item);
          steps.push({
            title: `第 ${i + 1} 步：执行 I（进栈 ${item}）`,
            action: `Push(${item})，top 由 ${st.length - 2} 增至 ${st.length - 1}`,
            predictPrompt: nextCh
              ? `当前栈深 = ${st.length}，下一步是 "${nextCh}"，执行后栈深变为多少？`
              : `全部 ${seq.length} 步完成，当前栈深 = ${st.length}，整个序列是否合法？`,
            predictOptions: nextCh
              ? [`${st.length + (nextCh === 'I' ? 1 : -1)}`, `${st.length + (nextCh === 'I' ? -1 : 1)}`]
              : ['合法，所有前缀均满足 I≥O 且终态栈空', '非法，曾下溢或终态非空'],
            predictAnswer: 0,
            stateSummary: `栈底→栈顶：[${st.join(', ')}] | 栈深 = ${st.length} | 前缀合法`,
            detail: `当前已处理前缀 "${seq.slice(0, i + 1)}"：进栈次数 ≥ 出栈次数，无下溢。`,
            codeLine: `S[++top] = ${item}; // size=${st.length}`,
            svg: renderStackSvg(st.slice(), `Push(${item})`),
          });
        } else {
          if (st.length === 0) {
            failed = true;
            steps.push({
              title: `第 ${i + 1} 步：执行 O（空栈出栈 → 非法下溢！）`,
              action: '尝试 Pop()，但 top == -1（空栈），操作立即非法中止！',
              predictPrompt: '后续还有 I 操作，能否挽救第 1 步已经发生的下溢？',
              predictOptions: ['不能！任何前缀一旦出现 O > I，整条序列立即判非法', '可以，只要总数 I == O 就合法'],
              predictAnswer: 0,
              stateSummary: '状态：ILLEGAL (Underflow) | top = -1 | 立即终止',
              detail: '这是 408 选择题经典陷阱：总进栈数等于总出栈数（如 OI）并不足够，必须对“每一个前缀”满足 I ≥ O！',
              codeLine: 'if (top == -1) return ERROR_UNDERFLOW;',
              svg: renderStackSvg([], 'ERROR: 空栈下溢!', true),
            });
            steps.push({
              title: '边界对照总结：OI 非法 vs IO 合法',
              action: 'OI 第 1 个前缀 O(1) > I(0) 立即下溢；改为 IO 则前缀 [I:1≥0, IO:1≥1] 全合法',
              predictPrompt: '判断任意长度 2n 的 I/O 序列是否合法，最简洁的充要条件是什么？',
              predictOptions: ['任意前缀均满足 I数 ≥ O数，且总 I数 == 总 O数', '只需首字符是 I 且末字符是 O'],
              predictAnswer: 0,
              stateSummary: '结论：OI = ILLEGAL（下溢）| 合法充要条件：∀前缀 I≥O 且 总I==总O',
              detail: '注意“首 I 末 O”只是必要条件而非充分条件（例如 IOOI 首 I 末 O，但前缀 IOO 仍下溢非法）。',
              codeLine: '// 合法序列计数 = 卡特兰数 C_n = C(2n,n)/(n+1)',
              svg: renderStackSvg([], 'OI 非法 | IO 合法', true),
            });
            break;
          }
          const popped = st.pop();
          steps.push({
            title: `第 ${i + 1} 步：执行 O（出栈 ${popped}）`,
            action: `Pop() 弹出栈顶 ${popped}，top 降至 ${st.length - 1}`,
            predictPrompt: nextCh
              ? `当前栈深 = ${st.length}，下一步操作 "${nextCh}" 会导致下溢吗？`
              : `序列 "${seq}" 全部执行完毕，终态栈深为 ${st.length}，是否合法？`,
            predictOptions: nextCh
              ? ['不会下溢', '会空栈下溢']
              : ['合法（每步无下溢且终态栈空）', '非法'],
            predictAnswer: nextCh === 'O' && st.length === 0 ? 1 : 0,
            stateSummary: `栈底→栈顶：[${st.length ? st.join(', ') : '空'}] | 弹出：${popped} | 栈深 = ${st.length}`,
            detail: i === seq.length - 1 && !failed
              ? `所有前缀均满足 I ≥ O，且终态 top = -1（空栈），序列 "${seq}" 完全合法！`
              : `遵循后进先出（LIFO），弹出最近入栈元素 ${popped}。`,
            codeLine: `x = S[top--]; // popped ${popped}`,
            svg: renderStackSvg(st.slice(), `Pop() -> ${popped}`),
          });
        }
      }
      return steps;
    }

    if (preset === 'linked_queue_del') {
      return [
        {
          title: '对比初始态：只剩 1 个有效结点 X 的链队列（带头结点 vs 不带头结点）',
          action: '带头结点：front→Head→X←rear；不带头结点：front→X←rear（均即将执行 DeQueue）',
          predictPrompt: '当链队列只剩最后一个数据结点 X 并执行出队时，除了修改队头指针，哪个指针最容易忘记同步更新？',
          predictOptions: ['队尾指针 rear！若漏改 rear，释放 X 后 rear 成为悬空指针', '只需释放 X，rear 自动变空'],
          predictAnswer: 0,
          stateSummary: '带头：front=Head, rear=X | 无头：front=X, rear=X | 队内元素数 = 1',
          detail: '408 数据结构高频失分点：出队平时只动 front，唯独在“删掉最后一个有效结点”时必须同时修正 rear！',
          codeLine: '// 两种约定出队末结点都要判 if (rear == p) ...',
          svg: renderLinkedQueueDelSvg('init'),
        },
        {
          title: '错误示范（经典 Bug）：只改队头、漏改 rear',
          action: '带头：Head->next=NULL 后 free(X)；无头：front=NULL 后 free(X) — 但 rear 仍指向已被 free 的 X！',
          predictPrompt: '此时如果继续执行一次 EnQueue(Y)（访问 rear->next = Y），会发生什么？',
          predictOptions: ['对已释放内存解引用（Use-After-Free 悬空指针崩溃），且新结点与 front 彻底断链！', '正常工作，自动连回队头'],
          predictAnswer: 0,
          stateSummary: '危险态：X 已 free，但 rear 仍悬空指向旧地址 X！',
          detail: '不带头结点链队列还要注意：空表入队第 1 个结点时，必须同时令 front = rear = s（不能只改 rear->next）。',
          codeLine: '// BUG: free(p); 未重置 rear -> rear 成悬空指针!',
          svg: renderLinkedQueueDelSvg('bug'),
        },
        {
          title: '正确分支 ①（带头结点）：rear 复位回指头结点 front',
          action: 'p = Q.front->next; Q.front->next = p->next; if (Q.rear == p) Q.rear = Q.front; free(p);',
          predictPrompt: '带头结点链队列删空后，队空判据与 front/rear 状态是什么？',
          predictOptions: ['front == rear（均指向头结点 Head，且 Head->next == NULL）', 'front == NULL && rear == NULL'],
          predictAnswer: 0,
          stateSummary: '带头终态：front == rear == Head | Head->next == NULL | 再次 EnQueue 直接挂到 rear->next',
          detail: '带头结点的核心优势：空表时 front 与 rear 仍指向有效头结点 Head，后续入队无需特判空表！',
          codeLine: 'if (Q.rear == p) Q.rear = Q.front; free(p);',
          svg: renderLinkedQueueDelSvg('headed_ok'),
        },
        {
          title: '正确分支 ②（不带头结点）：front 与 rear 同时置 NULL',
          action: 'p = Q.front; Q.front = p->next; if (Q.rear == p) Q.rear = NULL; free(p);',
          predictPrompt: '不带头结点链队列删空后，下一次 EnQueue(Y) 必须怎么处理？',
          predictOptions: ['先判 Q.front == NULL，若是空队则 Q.front = Q.rear = s', '直接执行 Q.rear->next = s'],
          predictAnswer: 0,
          stateSummary: '无头终态：front == NULL && rear == NULL | 空队入队须特判 front==NULL',
          detail: '一句话对照记牢：带头结点删末结点令 rear = front（回头结点）；无头结点删末结点令 front = rear = NULL！',
          codeLine: 'if (Q.rear == p) { Q.front = NULL; Q.rear = NULL; } free(p);',
          svg: renderLinkedQueueDelSvg('headless_ok'),
        },
      ];
    }

    // Circular Queue (MaxSize = 4, sacrifice 1 slot, max 3 items)
    const M = 4;
    const ops = [
      { op: 'init' },
      { op: 'enq', v: 'A' },
      { op: 'enq', v: 'B' },
      { op: 'enq', v: 'C' },
      { op: 'enq', v: 'D' }, // full boundary!
      { op: 'deq' },
      { op: 'enq', v: 'D' }, // wrap-around!
    ];
    const buf = [null, null, null, null];
    let front = 0, rear = 0;
    const steps = [];
    ops.forEach((act, idx) => {
      if (act.op === 'init') {
        steps.push({
          title: '初始态：循环队列（MaxSize=4，牺牲 1 格区分空/满）',
          action: 'front = 0, rear = 0（约定 rear 指向下一个待入队空位）',
          predictPrompt: '牺牲 1 个存储单元时，MaxSize=4 的循环队列最多能存几个元素？判满公式是什么？',
          predictOptions: ['最多 3 个；(rear + 1) % 4 == front', '最多 4 个；rear == front'],
          predictAnswer: 0,
          stateSummary: `front=${front}, rear=${rear} | 元素数=(rear-front+4)%4=0 | 队空`,
          detail: '若不牺牲 1 格且不增设 size/tag 字段，队空和队满都会出现 rear == front 无法区分。',
          codeLine: 'front = rear = 0; // empty: front == rear',
          svg: renderQueueSvg(buf.slice(), front, rear, '队空 (0/3)'),
        });
      } else if (act.op === 'enq') {
        const isFull = (rear + 1) % M === front;
        if (isFull) {
          steps.push({
            title: `第 ${idx} 步：尝试入队 ${act.v} → 触发队满边界！`,
            action: `检查 (rear+1)%4 = (${rear}+1)%4 = ${(rear + 1) % M} == front (${front}) → 队满拒绝`,
            predictPrompt: '此时下标 3 明明空着，为什么仍判队满？',
            predictOptions: ['若填入下标 3，rear 变为 0 会与 front==0 重合，无法与队空区分', '因为数组只能从 0 用到 2，下标 3 永远不能存数据'],
            predictAnswer: 0,
            stateSummary: `front=${front}, rear=${rear} | 队满拦截（注意：下标 3 并非永不可用，出队后仍可环回使用！）`,
            detail: '高频误区：牺牲的不是固定的“最后一个格子”，而是“始终空出 rear 指向的那 1 格”。只要 A 出队，下标 3 立刻就能存 D！',
            codeLine: 'if ((rear + 1) % MaxSize == front) return FULL;',
            svg: renderQueueSvg(buf.slice(), front, rear, `拒绝 ${act.v}：队满!`, true),
          });
        } else {
          const slot = rear;
          buf[slot] = act.v;
          rear = (rear + 1) % M;
          const cnt = (rear - front + M) % M;
          steps.push({
            title: `第 ${idx} 步：入队 ${act.v}（写入 Q[${slot}]）`,
            action: `Q[${slot}] = ${act.v}; rear = (${slot}+1)%4 = ${rear}`,
            predictPrompt: slot === 3
              ? 'rear 从 3 加 1 取模 4 后回到 0！此时元素个数公式 (rear-front+4)%4 等于多少？'
              : `当前 front=${front}, rear=${rear}，队内元素个数是多少？`,
            predictOptions: [`${cnt}`, `${cnt === 3 ? 2 : cnt + 1}`],
            predictAnswer: 0,
            stateSummary: `front=${front}, rear=${rear} | 元素数=${cnt}/3${slot === 3 ? '（成功环回使用下标 3！）' : ''}`,
            detail: slot === 3
              ? '环回验证成功：rear=0 < front=1，元素个数 (0 - 1 + 4) % 4 = 3，下标 3 完美存入 D。'
              : `顺序写入 Q[${slot}] 并模 ${M} 推进 rear。`,
            codeLine: `Q[${slot}] = '${act.v}'; rear = (${slot} + 1) % 4; // -> ${rear}`,
            svg: renderQueueSvg(buf.slice(), front, rear, `入队 ${act.v} -> Q[${slot}]`),
          });
        }
      } else {
        const out = buf[front];
        const slot = front;
        buf[slot] = null;
        front = (front + 1) % M;
        const cnt = (rear - front + M) % M;
        steps.push({
          title: `第 ${idx} 步：出队 ${out}（释放 Q[${slot}]）`,
          action: `x = Q[${slot}] (${out}); front = (${slot}+1)%4 = ${front}`,
          predictPrompt: '此时 front=1, rear=3，再入队 D 会写入哪个下标？',
          predictOptions: ['写入 Q[3]，然后 rear 环回为 0', '写入 Q[0]'],
          predictAnswer: 0,
          stateSummary: `front=${front}, rear=${rear} | 弹出 ${out} | 元素数=${cnt}/3`,
          detail: '出队仅推进 front = (front+1)%4；此刻 (rear+1)%4 = 0 != front(1)，队列不再满！',
          codeLine: `x = Q[${slot}]; front = (${slot} + 1) % 4; // -> ${front}`,
          svg: renderQueueSvg(buf.slice(), front, rear, `出队 ${out} (Q[${slot}])`),
        });
      }
    });
    return steps;
  }

  function renderStackSvg(items, badge, isErr) {
    const W = 520, H = 132;
    let body = `<rect x="44" y="24" width="320" height="82" rx="8" fill="#fafbfc" stroke="${isErr ? '#b8322a' : '#204E7A'}" stroke-width="1.6"/>`;
    body += `<text x="24" y="69" text-anchor="middle" font-size="11.5" font-weight="700" fill="#64748b">栈底</text>`;
    for (let i = 0; i < 4; i++) {
      const x = 58 + i * 74;
      const val = items[i];
      body += `<rect x="${x}" y="38" width="64" height="54" rx="6" fill="${val ? '#e6f2ef' : '#ffffff'}" stroke="${val ? '#135D56' : '#cbd5e1'}" stroke-width="1.5" stroke-dasharray="${val ? 'none' : '4 3'}"/>`;
      body += `<text x="${x + 32}" y="70" text-anchor="middle" font-size="14" font-weight="700" fill="${val ? '#135D56' : '#94a3b8'}">${val ? esc(val) : i}</text>`;
      if (i === items.length - 1) {
        body += `<text x="${x + 32}" y="16" text-anchor="middle" font-size="11.5" font-weight="700" fill="#9B4A2A">top=${i}</text>`;
      }
    }
    if (items.length === 0) {
      body += `<text x="90" y="16" text-anchor="middle" font-size="11.5" font-weight="700" fill="#9B4A2A">top=-1</text>`;
    }
    body += `<rect x="382" y="42" width="124" height="44" rx="8" fill="${isErr ? '#fdecec' : '#eef5f3'}" stroke="${isErr ? '#b8322a' : '#135D56'}" stroke-width="1.4"/>`;
    body += `<text x="444" y="69" text-anchor="middle" font-size="12.5" font-weight="700" fill="${isErr ? '#b8322a' : '#135D56'}">${esc(badge)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="栈状态图">${body}</svg>`;
  }

  function renderQueueSvg(buf, front, rear, badge, isErr) {
    const W = 520, H = 132;
    let body = '';
    for (let i = 0; i < buf.length; i++) {
      const x = 44 + i * 82;
      const val = buf[i];
      body += `<rect x="${x}" y="42" width="72" height="50" rx="7" fill="${val ? '#e8f1fa' : '#f8fafc'}" stroke="${val ? '#204E7A' : '#cbd5e1'}" stroke-width="1.6"/>`;
      body += `<text x="${x + 36}" y="71" text-anchor="middle" font-size="15" font-weight="700" fill="${val ? '#163554' : '#94a3b8'}">${val ? esc(val) : '空'}</text>`;
      body += `<text x="${x + 36}" y="110" text-anchor="middle" font-size="11" fill="#64748b">Q[${i}]</text>`;
      if (i === front) {
        body += `<text x="${x + 22}" y="30" text-anchor="middle" font-size="11.5" font-weight="700" fill="#135D56">front</text>`;
      }
      if (i === rear) {
        body += `<text x="${x + 52}" y="30" text-anchor="middle" font-size="11.5" font-weight="700" fill="#9B4A2A">rear</text>`;
      }
    }
    body += `<rect x="380" y="42" width="128" height="50" rx="8" fill="${isErr ? '#fdecec' : '#eef5f3'}" stroke="${isErr ? '#b8322a' : '#135D56'}" stroke-width="1.4"/>`;
    body += `<text x="444" y="71" text-anchor="middle" font-size="12" font-weight="700" fill="${isErr ? '#b8322a' : '#135D56'}">${esc(badge)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="循环队列状态图">${body}</svg>`;
  }

  function renderLinkedQueueDelSvg(stage) {
    const W = 540, H = 196;
    let body = `<defs><marker id="lqArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="#204E7A"/></marker>` +
      `<marker id="lqErr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,1 L9,5 L0,9 z" fill="#b8322a"/></marker></defs>`;
    // Top box: Headed Linked Queue
    body += `<rect x="6" y="6" width="528" height="86" rx="8" fill="#fbfcfd" stroke="#d9e4ec"/>`;
    body += `<text x="16" y="23" font-size="11.5" font-weight="700" fill="#135D56">① 带头结点链队列（Headed：空表判据 front == rear == Head）</text>`;
    // Head node
    body += `<rect x="76" y="42" width="66" height="32" rx="6" fill="#eef5f3" stroke="#135D56" stroke-width="1.6"/>`;
    body += `<text x="109" y="62" text-anchor="middle" font-size="12" font-weight="700" fill="#135D56">Head</text>`;
    body += `<text x="36" y="62" text-anchor="middle" font-size="11" font-weight="700" fill="#135D56">front</text>`;
    body += `<line x1="54" y1="58" x2="73" y2="58" stroke="#135D56" stroke-width="1.5" marker-end="url(#lqArr)"/>`;
    if (stage === 'init') {
      body += `<line x1="142" y1="58" x2="188" y2="58" stroke="#204E7A" stroke-width="1.6" marker-end="url(#lqArr)"/>`;
      body += `<rect x="192" y="42" width="66" height="32" rx="6" fill="#e8f1fa" stroke="#204E7A" stroke-width="1.6"/>`;
      body += `<text x="225" y="62" text-anchor="middle" font-size="13" font-weight="700" fill="#162838">X | ∧</text>`;
      body += `<text x="310" y="62" font-size="11.5" font-weight="700" fill="#9B4A2A">← rear (= p)</text>`;
      body += `<text x="415" y="62" font-size="11" fill="#64748b">待删除唯一结点 X</text>`;
    } else if (stage === 'bug') {
      body += `<text x="162" y="62" font-size="11.5" font-weight="700" fill="#135D56">→ NULL</text>`;
      body += `<rect x="234" y="42" width="76" height="32" rx="6" fill="#fdecec" stroke="#b8322a" stroke-width="1.6" stroke-dasharray="4 3"/>`;
      body += `<text x="272" y="62" text-anchor="middle" font-size="12" font-weight="700" fill="#b8322a">X (freed!)</text>`;
      body += `<line x1="358" y1="58" x2="313" y2="58" stroke="#b8322a" stroke-width="1.8" marker-end="url(#lqErr)"/>`;
      body += `<text x="364" y="62" font-size="11.5" font-weight="700" fill="#b8322a">rear 悬空危险!</text>`;
    } else {
      body += `<text x="164" y="62" font-size="12" font-weight="700" fill="#135D56">→ NULL</text>`;
      body += `<path d="M 109 84 L 109 76" stroke="#9B4A2A" stroke-width="1.6" marker-end="url(#lqArr)"/>`;
      body += `<text x="242" y="62" font-size="11.5" font-weight="700" fill="#135D56">✓ rear = front（安全复位回 Head）</text>`;
      body += `<text x="109" y="88" text-anchor="middle" font-size="10" font-weight="700" fill="#9B4A2A">rear</text>`;
    }

    // Bottom box: Headless Linked Queue
    body += `<rect x="6" y="102" width="528" height="88" rx="8" fill="#fbfcfd" stroke="#d9e4ec"/>`;
    body += `<text x="16" y="119" font-size="11.5" font-weight="700" fill="#204E7A">② 不带头结点链队列（Headless：空表判据 front == NULL &amp;&amp; rear == NULL）</text>`;
    if (stage === 'init') {
      body += `<text x="48" y="156" text-anchor="middle" font-size="11" font-weight="700" fill="#135D56">front</text>`;
      body += `<line x1="68" y1="152" x2="108" y2="152" stroke="#135D56" stroke-width="1.5" marker-end="url(#lqArr)"/>`;
      body += `<rect x="112" y="136" width="68" height="32" rx="6" fill="#e8f1fa" stroke="#204E7A" stroke-width="1.6"/>`;
      body += `<text x="146" y="156" text-anchor="middle" font-size="13" font-weight="700" fill="#162838">X | ∧</text>`;
      body += `<text x="234" y="156" font-size="11.5" font-weight="700" fill="#9B4A2A">← rear (= front = p)</text>`;
    } else if (stage === 'bug') {
      body += `<rect x="26" y="136" width="118" height="32" rx="6" fill="#eef5f3" stroke="#135D56" stroke-width="1.4"/>`;
      body += `<text x="85" y="156" text-anchor="middle" font-size="11.5" font-weight="700" fill="#135D56">front = NULL</text>`;
      body += `<rect x="234" y="136" width="76" height="32" rx="6" fill="#fdecec" stroke="#b8322a" stroke-width="1.6" stroke-dasharray="4 3"/>`;
      body += `<text x="272" y="156" text-anchor="middle" font-size="12" font-weight="700" fill="#b8322a">X (freed!)</text>`;
      body += `<line x1="358" y1="152" x2="313" y2="152" stroke="#b8322a" stroke-width="1.8" marker-end="url(#lqErr)"/>`;
      body += `<text x="364" y="156" font-size="11.5" font-weight="700" fill="#b8322a">rear 悬空危险!</text>`;
    } else if (stage === 'headed_ok') {
      body += `<rect x="26" y="136" width="128" height="32" rx="6" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.4"/>`;
      body += `<text x="90" y="156" text-anchor="middle" font-size="11.5" fill="#475569">无头结点无 Head</text>`;
      body += `<text x="174" y="156" font-size="11.5" fill="#475569">下一步：无头结点须将 front 与 rear 同时置 NULL</text>`;
    } else {
      body += `<rect x="26" y="136" width="128" height="32" rx="6" fill="#eef5f3" stroke="#135D56" stroke-width="1.5"/>`;
      body += `<text x="90" y="156" text-anchor="middle" font-size="12" font-weight="700" fill="#135D56">front = NULL</text>`;
      body += `<rect x="172" y="136" width="128" height="32" rx="6" fill="#eef5f3" stroke="#9B4A2A" stroke-width="1.5"/>`;
      body += `<text x="236" y="156" text-anchor="middle" font-size="12" font-weight="700" fill="#9B4A2A">rear = NULL</text>`;
      body += `<text x="316" y="156" font-size="11.5" font-weight="700" fill="#135D56">✓ 双双置空，零悬空！</text>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="带头与无头链队列删最后结点指针对比">${body}</svg>`;
  }

  /* ============================================================================
   * 1a-ext. Live 3-Convention Circular Queue Simulator (MaxSize = 6)
   *         Conventions: sacrifice1 (cap 5) | size (cap 6) | tag (cap 6)
   * ========================================================================== */
  const CQ_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  function cqCreateState(mode) {
    const m = (mode === 'size' || mode === 'tag') ? mode : 'sacrifice1';
    return {
      mode: m,
      M: 6,
      buf: [null, null, null, null, null, null],
      front: 0,
      rear: 0,
      size: 0,
      tag: 0,
      nextCharIdx: 0,
      lastOp: '初始空队：front = 0, rear = 0（点击上方入队/出队/环回演示实时观察）',
      lastCode: 'front = rear = 0; size = 0; tag = 0;',
      isErr: false,
    };
  }

  function cqEval(st) {
    const M = st.M || 6;
    const { front, rear, size, tag, mode } = st;
    if (mode === 'size') {
      return {
        modeLabel: '方案② 增设 size 计数器',
        cap: M,
        count: size,
        isEmpty: size === 0,
        isFull: size === M,
        emptyFormula: `size == 0`,
        fullFormula: `size == ${M}`,
        lenFormula: `size = ${size}`,
        keyPoint: '可用满全部 6 格；入队 size++，出队 size--，彻底消除 front==rear 二义性。',
      };
    }
    if (mode === 'tag') {
      const isEmpty = front === rear && tag === 0;
      const isFull = front === rear && tag === 1;
      const count = isFull ? M : (rear - front + M) % M;
      return {
        modeLabel: '方案③ 增设 tag 标记（0=出队, 1=入队）',
        cap: M,
        count,
        isEmpty,
        isFull,
        emptyFormula: `front == rear && tag == 0`,
        fullFormula: `front == rear && tag == 1`,
        lenFormula: isFull ? `front==rear && tag==1 ⇒ ${M}` : `(${rear} − ${front} + ${M}) % ${M} = ${count}`,
        keyPoint: '可用满全部 6 格；仅出队会致空（置 tag=0），仅入队会致满（置 tag=1）。',
      };
    }
    const count = (rear - front + M) % M;
    return {
      modeLabel: '方案① 牺牲 1 个存储单元',
      cap: M - 1,
      count,
      isEmpty: front === rear,
      isFull: (rear + 1) % M === front,
      emptyFormula: `front == rear`,
      fullFormula: `(rear + 1) % ${M} == front`,
      lenFormula: `(${rear} − ${front} + ${M}) % ${M} = ${count}`,
      keyPoint: '最多存 MaxSize−1 = 5 个元素；空出的是动态的 rear 格（非固定 Q[5]）。',
    };
  }

  function cqApplyOp(st, op, nextMode) {
    const M = st.M || 6;
    if (op === 'mode') {
      const targetMode = (nextMode === 'size' || nextMode === 'tag') ? nextMode : 'sacrifice1';
      const ev = cqEval(st);
      if (targetMode === 'sacrifice1' && ev.count >= M) {
        const fresh = cqCreateState('sacrifice1');
        fresh.lastOp = '切换至「牺牲 1 格」（最大容量 5 < 原 6 项），已自动重置为空队';
        return fresh;
      }
      const ns = Object.assign({}, st, { buf: st.buf.slice(), mode: targetMode, isErr: false });
      ns.size = ev.count;
      ns.tag = ev.count === 0 ? 0 : 1;
      ns.lastOp = `已切换至 ${cqEval(ns).modeLabel}（当前元素数 ${ev.count}/${cqEval(ns).cap}）`;
      ns.lastCode = `// mode = ${targetMode}, front=${ns.front}, rear=${ns.rear}, size=${ns.size}, tag=${ns.tag}`;
      return ns;
    }
    if (op === 'reset') {
      return cqCreateState(st.mode);
    }
    if (op === 'wrap') {
      const ns = cqCreateState(st.mode);
      ns.buf = ['C', null, null, null, 'A', 'B'];
      ns.front = 4;
      ns.rear = 1;
      ns.size = 3;
      ns.tag = 1;
      ns.nextCharIdx = 3;
      ns.lastOp = '环回态预设：Q[4]=A, Q[5]=B, Q[0]=C（rear=1 < front=4，验证取模回绕！）';
      ns.lastCode = 'rear = (5 + 1) % 6 = 0 -> 1; len = (1 - 4 + 6) % 6 = 3;';
      return ns;
    }
    const ev = cqEval(st);
    const ns = Object.assign({}, st, { buf: st.buf.slice(), isErr: false });
    if (op === 'enq') {
      if (ev.isFull) {
        ns.isErr = true;
        ns.lastOp = `队满拦截（${ev.fullFormula} 为真）：拒绝入队，当前已达上限 ${ev.count}/${ev.cap}！`;
        ns.lastCode = `if (${ev.fullFormula}) return FULL; // front=${ns.front}, rear=${ns.rear}`;
        return ns;
      }
      const ch = CQ_ALPHA[ns.nextCharIdx % CQ_ALPHA.length];
      const slot = ns.rear;
      ns.buf[slot] = ch;
      ns.rear = (ns.rear + 1) % M;
      ns.size = ev.count + 1;
      ns.tag = 1;
      ns.nextCharIdx = (ns.nextCharIdx + 1) % CQ_ALPHA.length;
      const wrapped = slot === M - 1 ? '（rear 模 6 环回至 0！）' : '';
      ns.lastOp = `入队 ${ch} → 写入 Q[${slot}]，rear 推进至 ${ns.rear}${wrapped}`;
      ns.lastCode = `Q[${slot}] = '${ch}'; rear = (${slot} + 1) % 6; // -> ${ns.rear}` +
        (ns.mode === 'size' ? ` size = ${ns.size};` : ns.mode === 'tag' ? ` tag = 1;` : '');
      return ns;
    }
    if (op === 'deq') {
      if (ev.isEmpty) {
        ns.isErr = true;
        ns.lastOp = `队空拦截（${ev.emptyFormula} 为真）：无法继续出队（Underflow）！`;
        ns.lastCode = `if (${ev.emptyFormula}) return EMPTY; // front=${ns.front}, rear=${ns.rear}`;
        return ns;
      }
      const slot = ns.front;
      const out = ns.buf[slot] || '?';
      ns.buf[slot] = null;
      ns.front = (ns.front + 1) % M;
      ns.size = Math.max(0, ev.count - 1);
      ns.tag = 0;
      const wrapped = slot === M - 1 ? '（front 模 6 环回至 0！）' : '';
      ns.lastOp = `出队 ${out}（释放 Q[${slot}]），front 推进至 ${ns.front}${wrapped}`;
      ns.lastCode = `x = Q[${slot}]; front = (${slot} + 1) % 6; // -> ${ns.front}` +
        (ns.mode === 'size' ? ` size = ${ns.size};` : ns.mode === 'tag' ? ` tag = 0;` : '');
      return ns;
    }
    return ns;
  }

  function renderCircularRingSvg(st) {
    const W = 540, H = 204;
    const M = st.M || 6;
    const ev = cqEval(st);
    const cx = 132, cy = 104, R = 59;
    let body = `<rect x="4" y="4" width="256" height="196" rx="10" fill="#fbfcfd" stroke="#d9e4ec"/>`;
    body += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="5 4"/>`;
    // Center status pill
    const cFill = ev.isFull ? '#fdecec' : ev.isEmpty ? '#f1f5f9' : '#eef5f3';
    const cStroke = ev.isFull ? '#b8322a' : ev.isEmpty ? '#64748b' : '#135D56';
    const cTxt = ev.isFull ? '队满' : ev.isEmpty ? '队空' : '运行中';
    body += `<circle cx="${cx}" cy="${cy}" r="30" fill="${cFill}" stroke="${cStroke}" stroke-width="1.6"/>`;
    body += `<text x="${cx}" y="${cy - 3}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${cStroke}">${cTxt}</text>`;
    body += `<text x="${cx}" y="${cy + 13}" text-anchor="middle" font-size="11" font-weight="700" fill="#162838">${ev.count} / ${ev.cap}</text>`;

    for (let i = 0; i < M; i++) {
      const ang = (-90 + i * (360 / M)) * Math.PI / 180;
      const sx = cx + R * Math.cos(ang);
      const sy = cy + R * Math.sin(ang);
      const val = st.buf[i];
      const isSac = st.mode === 'sacrifice1' && ev.isFull && i === st.rear;
      const fill = isSac ? '#fff4dc' : val ? '#e8f1fa' : '#ffffff';
      const stroke = isSac ? '#b45309' : val ? '#204E7A' : '#cbd5e1';
      body += `<rect x="${(sx - 20).toFixed(1)}" y="${(sy - 16).toFixed(1)}" width="40" height="32" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="${val || isSac ? 1.8 : 1.3}" ${isSac ? 'stroke-dasharray="3 2"' : ''}/>`;
      body += `<text x="${sx.toFixed(1)}" y="${(sy + 3).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="${val ? '#163554' : isSac ? '#b45309' : '#94a3b8'}">${val ? esc(val) : (isSac ? '留空' : '·')}</text>`;
      body += `<text x="${sx.toFixed(1)}" y="${(sy + 13).toFixed(1)}" text-anchor="middle" font-size="8.5" fill="#64748b">[${i}]</text>`;

      // Outer pointer labels (clean breathing room outside slot boxes)
      const ox = cx + (R + 40) * Math.cos(ang);
      const oy = cy + (R + 28) * Math.sin(ang);
      if (i === st.front && i === st.rear) {
        body += `<text x="${ox.toFixed(1)}" y="${(oy - 2).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#135D56">F=${i}</text>`;
        body += `<text x="${ox.toFixed(1)}" y="${(oy + 10).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#9B4A2A">R=${i}</text>`;
      } else if (i === st.front) {
        body += `<text x="${ox.toFixed(1)}" y="${(oy + 4).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#135D56">front</text>`;
      } else if (i === st.rear) {
        body += `<text x="${ox.toFixed(1)}" y="${(oy + 4).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#9B4A2A">rear</text>`;
      }
    }

    // Right panel: Linear array view + live pointer indices
    body += `<rect x="268" y="4" width="268" height="196" rx="10" fill="#fbfcfd" stroke="#d9e4ec"/>`;
    body += `<text x="280" y="24" font-size="11.5" font-weight="700" fill="#204E7A">底层顺序数组 Q[0..5] 展开视图</text>`;
    for (let i = 0; i < M; i++) {
      const ax = 280 + i * 41;
      const val = st.buf[i];
      const isSac = st.mode === 'sacrifice1' && ev.isFull && i === st.rear;
      body += `<rect x="${ax}" y="52" width="37" height="36" rx="5" fill="${isSac ? '#fff4dc' : val ? '#e8f1fa' : '#fff'}" stroke="${isSac ? '#b45309' : val ? '#204E7A' : '#cbd5e1'}" stroke-width="1.4"/>`;
      body += `<text x="${ax + 18.5}" y="75" text-anchor="middle" font-size="13.5" font-weight="700" fill="${val ? '#162838' : '#94a3b8'}">${val ? esc(val) : (isSac ? '空' : '·')}</text>`;
      body += `<text x="${ax + 18.5}" y="102" text-anchor="middle" font-size="10" fill="#64748b">${i}</text>`;
      if (i === st.front) body += `<text x="${ax + 18.5}" y="44" text-anchor="middle" font-size="10" font-weight="700" fill="#135D56">F</text>`;
      if (i === st.rear) body += `<text x="${ax + 18.5}" y="${i === st.front ? 33 : 44}" text-anchor="middle" font-size="10" font-weight="700" fill="#9B4A2A">R</text>`;
    }
    body += `<text x="280" y="128" font-size="11.5" font-weight="700" fill="#162838">front = ${st.front}   rear = ${st.rear}${st.mode === 'size' ? `   size = ${st.size}` : ''}${st.mode === 'tag' ? `   tag = ${st.tag}` : ''}</text>`;
    body += `<text x="280" y="148" font-size="11" fill="#135D56">判空：${esc(ev.emptyFormula)} → ${ev.isEmpty ? 'TRUE' : 'false'}</text>`;
    body += `<text x="280" y="166" font-size="11" fill="${ev.isFull ? '#b8322a' : '#9B4A2A'}">判满：${esc(ev.fullFormula)} → ${ev.isFull ? 'TRUE' : 'false'}</text>`;
    body += `<text x="280" y="185" font-size="11" font-weight="700" fill="#204E7A">长度：${esc(ev.lenFormula)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="循环队列三约定环形与数组实时模拟图">${body}</svg>`;
  }

  // (c) DS09: KMP next / nextval & Deterministic Matching Stepper (1-based standard 408 convention!)
  function computeKmpTables(pattern) {
    const m = pattern.length;
    const next = new Array(m + 1).fill(0);
    next[1] = 0;
    let i = 1, j = 0;
    while (i < m) {
      if (j === 0 || pattern[i - 1] === pattern[j - 1]) {
        i++;
        j++;
        next[i] = j;
      } else {
        j = next[j];
      }
    }
    const nextval = new Array(m + 1).fill(0);
    nextval[1] = 0;
    for (let k = 2; k <= m; k++) {
      nextval[k] = pattern[k - 1] === pattern[next[k] - 1] ? nextval[next[k]] : next[k];
    }
    return { next: next.slice(1), nextval: nextval.slice(1) };
  }

  function simKmp(preset) {
    const useNextval = preset === 'nextval';
    const text = 'ababaabab';
    const pat = 'abaab';
    const { next, nextval } = computeKmpTables(pat);
    // Verified for "abaab": next = [0,1,1,2,2], nextval = [0,1,0,2,1]
    const tbl = useNextval ? nextval : next;
    const tblName = useNextval ? 'nextval' : 'next';
    const steps = [];

    steps.push({
      title: `预处理完成：模式串 "${pat}" 的 1-based ${tblName} 表`,
      action: `next = [${next.join(', ')}]，nextval = [${nextval.join(', ')}]`,
      predictPrompt: `对于模式串 "${pat}"，j=3 ('a') 处 next[3]=1 且 P[3]==P[1]=='a'，因此 nextval[3] 应优化为多少？`,
      predictOptions: ['0（跳过无意义的同字符二次失配）', '1（保持与 next[3] 相同）'],
      predictAnswer: 0,
      stateSummary: `主串 S="${text}" | 模式串 P="${pat}" | 模式：${tblName}`,
      detail: '408 统一 1-based 口径：next[1]=0，其余位 = 最长相等真前后缀长度 + 1；若 P[j] == P[next[j]]，则 nextval[j] = nextval[next[j]]。',
      codeLine: `${tblName}[1..5] = [${tbl.join(', ')}];`,
      svg: renderKmpSvg(text, pat, 1, 1, '准备匹配', tbl, tblName),
    });

    let i = 1, j = 1, cmp = 0;
    while (i <= text.length && j <= pat.length && steps.length < 30) {
      if (j === 0) {
        i++;
        j = 1;
        steps.push({
          title: `j=0 整体右移：i→${i}, j→1`,
          action: '首字符失配（j==0），主串指针 i 右移 1 位，模式串从 j=1 重新对齐',
          predictPrompt: `此时对齐 S[${i}]='${text[i - 1]}' 与 P[1]='${pat[0]}'，能匹配吗？`,
          predictOptions: ['匹配', '失配'],
          predictAnswer: text[i - 1] === pat[0] ? 0 : 1,
          stateSummary: `i=${i}, j=${j} | 累计字符比较=${cmp} 次`,
          detail: '当 j 回退到 0，说明当前主串字符不可能作为模式串开头，i 必须前进一步且绝不回溯。',
          codeLine: 'if (j == 0) { i++; j = 1; }',
          svg: renderKmpSvg(text, pat, i, j, `右移对齐 i=${i}, j=1`, tbl, tblName),
        });
        continue;
      }
      cmp++;
      const sCh = text[i - 1];
      const pCh = pat[j - 1];
      if (sCh === pCh) {
        const matchedAll = j === pat.length;
        const curI = i, curJ = j;
        i++;
        j++;
        steps.push({
          title: `第 ${cmp} 次比较：S[${curI}]='${sCh}' == P[${curJ}]='${pCh}'（匹配）`,
          action: matchedAll ? `全部 ${pat.length} 位匹配成功！起始位置 = ${curI - pat.length + 1}` : `i→${i}, j→${j}`,
          predictPrompt: matchedAll
            ? `匹配成功的起始下标（1-based）是 ${curI - pat.length + 1}，主串指针 i 曾回溯过吗？`
            : `接下来比较 S[${i}]='${text[i - 1]}' 与 P[${j}]='${pat[j - 1]}'，结果是？`,
          predictOptions: matchedAll
            ? ['从未回溯，i 单调递增', '回溯过']
            : ['匹配', '失配并按表回退 j'],
          predictAnswer: matchedAll ? 0 : (text[i - 1] === pat[j - 1] ? 0 : 1),
          stateSummary: matchedAll
            ? `匹配成功！起点=${curI - pat.length + 1} | 总比较=${cmp} 次（${tblName}）`
            : `比较 #${cmp} 命中 | 下一步 i=${i}, j=${j}`,
          detail: matchedAll
            ? `完整走完 ${tblName} 匹配：共比较 ${cmp} 次（next 需比较 12 次，nextval 仅需 11 次，减少了冗余同字符比较）。`
            : '字符相等，主串与模式串指针同步右移。',
          codeLine: matchedAll ? `return i - m; // ${curI - pat.length + 1}` : `i++; j++; // (${i}, ${j})`,
          svg: renderKmpSvg(text, pat, curI, curJ, matchedAll ? `成功! 起点=${curI - pat.length + 1}` : `匹配 #${cmp}`, tbl, tblName, true),
        });
      } else {
        const nextJ = tbl[j - 1];
        const curI = i, curJ = j;
        j = nextJ;
        steps.push({
          title: `第 ${cmp} 次比较：S[${curI}]='${sCh}' != P[${curJ}]='${pCh}'（失配回退）`,
          action: `主串 i=${curI} 保持不动！查表 j = ${tblName}[${curJ}] = ${nextJ}`,
          predictPrompt: nextJ === 0
            ? 'j 回退到 0 后，下一拍主串指针 i 会怎样变化？'
            : `回退后下一步将比较 S[${curI}]='${sCh}' 与 P[${nextJ}]='${pat[nextJ - 1]}'，会匹配吗？`,
          predictOptions: nextJ === 0
            ? ['i 右移 1 位，j 置 1', 'i 保持不动']
            : ['匹配', '再次失配'],
          predictAnswer: nextJ === 0 ? 0 : (text[curI - 1] === pat[nextJ - 1] ? 0 : 1),
          stateSummary: `i=${curI} 不回溯 | j: ${curJ} → ${nextJ} | 累计比较=${cmp}`,
          detail: useNextval && curJ === 3
            ? 'nextval[3]=0 直接省掉一次已知必败的 P[1] 比较！'
            : `按 ${tblName}[${curJ}] = ${nextJ} 滑动模式串，利用已匹配前缀信息避免主串指针回溯。`,
          codeLine: `j = ${tblName}[${curJ}]; // j -> ${nextJ}`,
          svg: renderKmpSvg(text, pat, curI, curJ, `失配: j=${curJ}→${nextJ}`, tbl, tblName, false),
        });
      }
    }
    return steps;
  }

  function renderKmpSvg(text, pat, i, j, badge, tbl, tblName, isMatch) {
    const W = 520, H = 148;
    const cell = 38, x0 = 54;
    let body = `<text x="12" y="42" font-size="12" font-weight="700" fill="#204E7A">主串 S</text>`;
    for (let k = 1; k <= text.length; k++) {
      const x = x0 + (k - 1) * cell;
      const hi = k === i;
      body += `<rect x="${x}" y="22" width="34" height="30" rx="5" fill="${hi ? (isMatch === false ? '#fdecec' : '#e6f2ef') : '#f8fafc'}" stroke="${hi ? (isMatch === false ? '#b8322a' : '#135D56') : '#cbd5e1'}" stroke-width="${hi ? 2 : 1.2}"/>`;
      body += `<text x="${x + 17}" y="42" text-anchor="middle" font-size="14" font-weight="700" fill="#162838">${esc(text[k - 1])}</text>`;
      body += `<text x="${x + 17}" y="15" text-anchor="middle" font-size="10" fill="#64748b">${k}</text>`;
    }
    const offset = i - Math.max(1, j);
    body += `<text x="12" y="88" font-size="12" font-weight="700" fill="#9B4A2A">模式 P</text>`;
    for (let k = 1; k <= pat.length; k++) {
      const x = x0 + (offset + k - 1) * cell;
      const hi = k === j;
      body += `<rect x="${x}" y="68" width="34" height="30" rx="5" fill="${hi ? (isMatch === false ? '#fdecec' : '#fff4dc') : '#fffaf5'}" stroke="${hi ? (isMatch === false ? '#b8322a' : '#9B4A2A') : '#e2c5b5'}" stroke-width="${hi ? 2 : 1.2}"/>`;
      body += `<text x="${x + 17}" y="88" text-anchor="middle" font-size="14" font-weight="700" fill="#162838">${esc(pat[k - 1])}</text>`;
      body += `<text x="${x + 17}" y="112" text-anchor="middle" font-size="10" fill="#9B4A2A">${tblName[0]}:${tbl[k - 1]}</text>`;
    }
    body += `<text x="54" y="136" font-size="12" font-weight="700" fill="${isMatch === false ? '#b8322a' : '#135D56'}">${esc(badge)}  |  ${tblName}=[${tbl.join(',')}]</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="KMP 步进对齐图">${body}</svg>`;
  }

  // (d) DS10-DS17: AVL LR Rotation & Max-Heap Build/Sift-Down
  function simTreeHeap(preset) {
    if (preset === 'heap') {
      // Build Max-Heap on 1-based array [_, 12, 35, 20, 40, 18, 50, 15]
      const arr = [null, 12, 35, 20, 40, 18, 50, 15];
      const n = 7;
      const steps = [{
        title: '初始态：待建大根堆序列 [12, 35, 20, 40, 18, 50, 15]',
        action: 'n=7，自底向上建堆从最后一个非叶结点 ⌊n/2⌋ = 3 开始下坠',
        predictPrompt: '下标 4..7 是叶结点，为什么建堆无需检查它们？首个待调整结点是谁？',
        predictOptions: ['叶结点天然满足堆序；首个调整 i=3（值 20）', '必须从根 i=1 开始调整'],
        predictAnswer: 0,
        stateSummary: `堆数组(1..7)：[${arr.slice(1).join(', ')}] | 待下坠：i=3 (20)`,
        detail: '自底向上建堆（Floyd 算法）只需处理 i = ⌊n/2⌋ down to 1，总时间复杂度 O(n) 而非 O(n log n)！',
        codeLine: 'for (int i = n/2; i >= 1; i--) HeadAdjust(A, i, n);',
        svg: renderHeapSvg(arr.slice(1), [3]),
      }];

      for (let i = Math.floor(n / 2); i >= 1; i--) {
        let k = i;
        while (2 * k <= n) {
          let c = 2 * k;
          if (c + 1 <= n && arr[c + 1] > arr[c]) c++;
          if (arr[k] >= arr[c]) break;
          const parentVal = arr[k], childVal = arr[c];
          arr[k] = childVal;
          arr[c] = parentVal;
          steps.push({
            title: `下坠交换：A[${k}](${parentVal}) ↔ A[${c}](${childVal})`,
            action: `较大孩子 A[${c}]=${childVal} 上浮至位置 ${k}，${parentVal} 下沉至位置 ${c}`,
            predictPrompt: 2 * c <= n
              ? `${parentVal} 落到位置 ${c} 后，其左右孩子为 [${arr[2 * c]}${2 * c + 1 <= n ? ',' + arr[2 * c + 1] : ''}]，还需继续下坠吗？`
              : `位置 ${c} 已是叶结点，本轮 i=${i} 下坠结束。此时 A[1..7] 首元素是谁？`,
            predictOptions: 2 * c <= n
              ? ['需要继续下坠（仍有孩子更大）', '满足堆序，停止下坠']
              : [`A[1]=${arr[1]}`, `A[1]=${parentVal}`],
            predictAnswer: 2 * c <= n ? ((arr[2 * c] > parentVal || (2 * c + 1 <= n && arr[2 * c + 1] > parentVal)) ? 0 : 1) : 0,
            stateSummary: `堆数组(1..7)：[${arr.slice(1).join(', ')}] | 交换 (${k}↔${c})`,
            detail: `大根堆要求每个双亲 ≥ 左右孩子，下坠总是与“较大孩子”交换。`,
            codeLine: `swap(A[${k}], A[${c}]); // [${arr.slice(1).join(', ')}]`,
            svg: renderHeapSvg(arr.slice(1), [k, c]),
          });
          k = c;
        }
      }
      steps.push({
        title: '终态：合法大根堆构建完成',
        action: `最终堆数组：[${arr.slice(1).join(', ')}]，堆顶最大值 = ${arr[1]}`,
        predictPrompt: '此时若执行一次堆排序的“输出堆顶并重建”，应把堆顶 50 与哪个元素交换？',
        predictOptions: ['与当前堆尾 A[7] 交换，再对 A[1..6] 下坠调整', '直接删除 A[1] 并让数组整体左移'],
        predictAnswer: 0,
        stateSummary: `合法大根堆：[${arr.slice(1).join(', ')}] | 建堆 O(n) | 单次下坠 O(log n)`,
        detail: '验证全部父子对：50≥{40,20}，40≥{35,18}，20≥{12,15}，全部满足大根堆性质。',
        codeLine: '// BuildMaxHeap done: root = 50',
        svg: renderHeapSvg(arr.slice(1), [1]),
      });
      return steps;
    }

    // Default: AVL LR Double Rotation (insert 30, 10, 20)
    return [
      {
        title: '第 1 步：依次插入 30、10 后再插入 20',
        action: '20 落入 30 的左子树(10)的右孩子位置 → 触发 LR 型失衡！',
        predictPrompt: '离新插入结点 20 最近的最小不平衡子树根是谁？它的平衡因子 BF 是多少？',
        predictOptions: ['结点 30，BF = +2（左子树高 2，右子树高 0）', '结点 10，BF = -2'],
        predictAnswer: 0,
        stateSummary: '最小不平衡根 = 30 (BF=+2) | 路径：30 →(L) 10 →(R) 20 → LR 型',
        detail: '判断失衡类型看“最小不平衡根向新结点的前两步方向”：先左(L)后右(R)即 LR 型，需先左旋左孩子、再右旋失衡根。',
        codeLine: 'BF(30) = h(10) - h(NULL) = 2 - 0 = +2 -> LR 失衡',
        svg: renderAvlSvg('lr_0'),
      },
      {
        title: '第 2 步：对左孩子 10 执行左旋（L-Rotate）',
        action: '以 10 为轴左旋：20 升为 30 的新左孩子，10 降为 20 的左孩子',
        predictPrompt: '局部左旋后，30 的不平衡形态转化成了哪种单旋类型？',
        predictOptions: ['转化为 LL 型（30-20-10 向左一线）', '转化为 RR 型'],
        predictAnswer: 0,
        stateSummary: '中间态：30 →(L) 20 →(L) 10 | 已化归为 LL 型',
        detail: '左旋保持 BST 中序 10 < 20 < 30 严格不变！',
        codeLine: 'LeftRotate(node_10); // 10 成为 20 的左孩子',
        svg: renderAvlSvg('lr_1'),
      },
      {
        title: '第 3 步：对原失衡根 30 执行右旋（R-Rotate）',
        action: '以 30 为轴右旋：20 升为新根，10 在左、30 在右，全树恢复平衡！',
        predictPrompt: '旋转结束后，新树的中序遍历结果是否仍为 [10, 20, 30]？各结点 BF 为多少？',
        predictOptions: ['是 [10, 20, 30]，全部结点 BF = 0', '中序变为 [20, 10, 30]'],
        predictAnswer: 0,
        stateSummary: '终态：根=20 (左=10, 右=30) | 全树 BF=0 | 中序=[10,20,30]',
        detail: '记忆口诀：LR 双旋后一定是“中间值（20）当新根，小的（10）去左边，大的（30）去右边”。',
        codeLine: 'RightRotate(node_30); // root = 20, BF = 0',
        svg: renderAvlSvg('lr_2'),
      },
    ];
  }

  function renderAvlSvg(stage) {
    const W = 520, H = 145;
    const node = (x, y, v, bf, hi) =>
      `<circle cx="${x}" cy="${y}" r="18" fill="${hi ? '#fdecec' : '#eef5f3'}" stroke="${hi ? '#b8322a' : '#135D56'}" stroke-width="1.8"/>` +
      `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="13.5" font-weight="700" fill="#162838">${v}</text>` +
      `<text x="${x + 26}" y="${y + 4}" font-size="10.5" font-weight="700" fill="${hi ? '#b8322a' : '#64748b'}">BF=${bf}</text>`;
    let body = '';
    if (stage === 'lr_0') {
      body += `<line x1="250" y1="30" x2="180" y2="74" stroke="#204E7A" stroke-width="1.6"/><line x1="180" y1="74" x2="235" y2="118" stroke="#9B4A2A" stroke-width="1.8"/>`;
      body += node(250, 30, 30, '+2', true) + node(180, 74, 10, '-1', false) + node(235, 118, 20, '0', false);
    } else if (stage === 'lr_1') {
      body += `<line x1="260" y1="30" x2="195" y2="74" stroke="#204E7A" stroke-width="1.6"/><line x1="195" y1="74" x2="135" y2="118" stroke="#204E7A" stroke-width="1.6"/>`;
      body += node(260, 30, 30, '+2', true) + node(195, 74, 20, '+1', false) + node(135, 118, 10, '0', false);
    } else {
      body += `<line x1="250" y1="36" x2="175" y2="96" stroke="#135D56" stroke-width="1.8"/><line x1="250" y1="36" x2="325" y2="96" stroke="#135D56" stroke-width="1.8"/>`;
      body += node(250, 36, 20, '0', false) + node(175, 96, 10, '0', false) + node(325, 96, 30, '0', false);
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="AVL 树旋转图">${body}</svg>`;
  }

  function renderHeapSvg(vals, hiList) {
    const W = 520, H = 148;
    const pos = [[], [260, 28], [160, 72], [360, 72], [110, 120], [210, 120], [310, 120], [410, 120]];
    let body = '';
    for (let i = 2; i <= vals.length; i++) {
      const p = Math.floor(i / 2);
      body += `<line x1="${pos[p][0]}" y1="${pos[p][1]}" x2="${pos[i][0]}" y2="${pos[i][1]}" stroke="#94a3b8" stroke-width="1.5"/>`;
    }
    for (let i = 1; i <= vals.length; i++) {
      const [x, y] = pos[i];
      const hi = hiList.includes(i);
      body += `<circle cx="${x}" cy="${y}" r="17" fill="${hi ? '#fff4dc' : '#f4f8fc'}" stroke="${hi ? '#9B4A2A' : '#204E7A'}" stroke-width="${hi ? 2 : 1.5}"/>`;
      body += `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="#162838">${vals[i - 1]}</text>`;
      body += `<text x="${x + 22}" y="${y - 8}" font-size="9.5" fill="#64748b">[${i}]</text>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="大根堆树形图">${body}</svg>`;
  }

  // (e) CO10-12 / U07-U09: 2-Way Set-Associative Cache & TLB/Page-Table Address Translation
  function simCacheTlb(preset) {
    if (preset === 'tlb') {
      // 16-bit VA: 4-bit VPN (16 pages), 12-bit Offset (4KB page)
      // Access sequence: 0x3A10 (TLB miss, Page Table hit -> PFN=0x5), 0x3A24 (TLB hit -> PFN=0x5), 0x7008 (TLB miss, Page Fault!)
      return [
        {
          title: '地址拆分规则：16 位虚地址 = 4 位虚页号 VPN + 12 位页内偏移 Offset',
          action: '页面大小 = 2^12 = 4 KB；初始 TLB 空，页表中 VPN=0x3 有效（页框 PFN=0x5），VPN=0x7 无效（未装入）',
          predictPrompt: '访问虚拟地址 0x3A10 时，虚页号 VPN 和页内偏移 Offset 分别是多少？',
          predictOptions: ['VPN = 0x3，Offset = 0xA10', 'VPN = 0x3A，Offset = 0x10'],
          predictAnswer: 0,
          stateSummary: '页大小 4KB (12 bit) | TLB：[空] | 页表：3→(有效, PFN=5), 7→(无效)',
          detail: '地址转换黄金口诀：页内偏移（低 12 位）在虚实转换中一字不动，只把高 4 位 VPN 翻译成物理页框号 PFN！',
          codeLine: 'VPN = VA >> 12; Offset = VA & 0xFFF;',
          svg: renderAddrSplitSvg('0x3A10', [['VPN (4b)', '0x3', '#204E7A'], ['Offset (12b)', '0xA10', '#135D56']], '待查 TLB'),
        },
        {
          title: '访问 1：VA = 0x3A10（TLB 缺失 → 查慢表命中 → 写回 TLB）',
          action: 'TLB 未命中 VPN=0x3；访问内存页表查得 Valid=1, PFN=0x5；拼接 PA = 0x5A10，并将 (0x3→0x5) 填入 TLB',
          predictPrompt: '本次访存一共访问了几次主存？（含查页表与取真实数据）',
          predictOptions: ['2 次主存（1 次查页表 + 1 次按物理地址 0x5A10 取数据）', '1 次主存'],
          predictAnswer: 0,
          stateSummary: 'PA = 0x5A10 | TLB 更新：[0x3 → 0x5] | 主存访问 = 2 次',
          detail: '慢表命中但快表未命中时，共需访问 2 次主存（一级页表），随后立即回填 TLB 以加速后续同页访问。',
          codeLine: 'PA = (0x5 << 12) | 0xA10 = 0x5A10; TLB.put(0x3, 0x5);',
          svg: renderAddrSplitSvg('PA = 0x5A10', [['PFN (4b)', '0x5', '#9B4A2A'], ['Offset (12b)', '0xA10', '#135D56']], 'TLB未中→页表中→回填TLB'),
        },
        {
          title: '访问 2：VA = 0x3A24（TLB 直接命中！）',
          action: 'VPN=0x3 命中 TLB 直接得 PFN=0x5，无需查内存页表，拼接 PA = 0x5A24',
          predictPrompt: '本次 TLB 命中后，共需访问几次主存？',
          predictOptions: ['仅 1 次主存（直接按 PA=0x5A24 取数据）', '仍需 2 次主存'],
          predictAnswer: 0,
          stateSummary: 'PA = 0x5A24 | TLB 命中！| 主存访问 = 1 次',
          detail: '这就是空间局部性配合快表（TLB）的威力：同一 4KB 页内的后续访存彻底省去查页表开销。',
          codeLine: 'TLB.hit(0x3) -> PFN=0x5; PA = 0x5A24;',
          svg: renderAddrSplitSvg('PA = 0x5A24', [['PFN (4b)', '0x5', '#135D56'], ['Offset (12b)', '0xA24', '#135D56']], 'TLB 命中! 主存仅1次'),
        },
        {
          title: '访问 3：VA = 0x7008（TLB 缺失 + 页表 Valid=0 → 缺页异常！）',
          action: 'TLB 未命中且页表项 VPN=0x7 的有效位 Valid=0 → 触发内中断（缺页异常），交由 OS 从外存调页',
          predictPrompt: '缺页异常发生后，OS 调入页面更新页表完毕，CPU 返回后重新执行哪条指令？',
          predictOptions: ['重新执行引起缺页的那条访存指令', '跳过该指令执行下一条'],
          predictAnswer: 0,
          stateSummary: 'VPN=0x7 Valid=0 → Page Fault（内中断/故障 Fault）→ 调页后重执本指令',
          detail: '408 必考区分：TLB 缺失可硬件/软件处理不涉及磁盘；缺页异常（Page Fault）一定涉及外存调入与进程阻塞，处理完后回到原指令重执行。',
          codeLine: 'if (!PT[0x7].valid) raise_page_fault(0x7);',
          svg: renderAddrSplitSvg('VA = 0x7008', [['VPN (4b)', '0x7 (Valid=0)', '#b8322a'], ['Offset (12b)', '0x008', '#64748b']], '缺页异常 → 交OS调页'),
        },
      ];
    }

    // Default: 2-Way Set-Associative Cache (8-bit byte addr: 3-bit Tag, 2-bit Set [4 sets], 3-bit Block Offset [8B block])
    // Deterministic trace with real LRU state
    const sets = Array.from({ length: 4 }, () => [{ v: 0, tag: null, lru: 0 }, { v: 0, tag: null, lru: 0 }]);
    const seq = [0x04, 0x24, 0x44, 0x06]; // All map to Set 0 (bits 4..3 = 00): tags 0, 1, 2, 0 -> miss, miss, miss(evicts tag 0), miss(compulsory/conflict!)
    let tick = 0;
    const steps = [{
      title: '初始态：2 路组相联 Cache（4 组 × 2 路，块大小 8B）',
      action: '8 位主存地址划分：高 3 位 Tag | 中 2 位组号 Set (bits 4..3) | 低 3 位块内偏移 Offset (bits 2..0)',
      predictPrompt: '主存字节地址 0x24 (0010_0100₂) 的 Tag、组号 Set、块内偏移分别是多少？',
      predictOptions: ['Tag = 1 (001₂), Set = 0 (00₂), Offset = 4 (100₂)', 'Tag = 2, Set = 1, Offset = 4'],
      predictAnswer: 0,
      stateSummary: 'Set 0 两路：[空, 空] | 替换策略：LRU',
      detail: '关键计算：块大小 8B → 块内偏移 log₂8 = 3 位；总组数 4 → 组号 log₂4 = 2 位；剩余 8-3-2 = 3 位给主存字块标记 Tag。',
      codeLine: 'Tag=(addr>>5)&7; Set=(addr>>3)&3; Off=addr&7;',
      svg: renderAddrSplitSvg('8位地址划分', [['Tag (3b)', 'b7..b5', '#9B4A2A'], ['Set (2b)', 'b4..b3', '#204E7A'], ['Off (3b)', 'b2..b0', '#135D56']], 'Set0: [空 | 空]'),
    }];

    seq.forEach((addr, idx) => {
      tick++;
      const tag = (addr >> 5) & 7;
      const setIdx = (addr >> 3) & 3;
      const off = addr & 7;
      const ways = sets[setIdx];
      const hitWay = ways.findIndex(w => w.v === 1 && w.tag === tag);
      let outcome = '';
      if (hitWay >= 0) {
        ways[hitWay].lru = tick;
        outcome = `命中 路${hitWay}`;
      } else {
        const emptyWay = ways.findIndex(w => w.v === 0);
        if (emptyWay >= 0) {
          ways[emptyWay] = { v: 1, tag, lru: tick };
          outcome = `缺失 → 装入空路${emptyWay}`;
        } else {
          const victim = ways[0].lru <= ways[1].lru ? 0 : 1;
          const evicted = ways[victim].tag;
          ways[victim] = { v: 1, tag, lru: tick };
          outcome = `缺失 → LRU淘汰Tag=${evicted}(路${victim})并装入Tag=${tag}`;
        }
      }
      const snap = ways.map((w, wi) => `路${wi}:${w.v ? `T=${w.tag}(t=${w.lru})` : '空'}`).join(' | ');
      const nextAddr = seq[idx + 1];
      const nextTag = nextAddr != null ? ((nextAddr >> 5) & 7) : null;
      const nextWillHit = nextTag != null && ways.some(w => w.v === 1 && w.tag === nextTag);
      steps.push({
        title: `访问 ${idx + 1}：0x${addr.toString(16).toUpperCase().padStart(2, '0')}（Tag=${tag}, Set=${setIdx}, Off=${off}）`,
        action: outcome,
        predictPrompt: nextAddr != null
          ? `下一次访问 0x${nextAddr.toString(16).toUpperCase().padStart(2, '0')}（同属 Set 0，Tag=${nextTag}），Cache 会命中还是缺失？`
          : '4 次同组访问中，第 4 次访问 0x06（Tag=0）为什么也缺失了？',
        predictOptions: nextAddr != null
          ? ['命中', '缺失']
          : ['因为第 3 次访问 Tag=2 时，2 路已满，LRU 淘汰了最早访问的 Tag=0（冲突缺失）', '因为 0x06 和 0x04 不在同一块'],
        predictAnswer: nextAddr != null ? (nextWillHit ? 0 : 1) : 0,
        stateSummary: `Set 0 状态：[${snap}]`,
        detail: idx === 3
          ? '0x04 与 0x06 同属 Tag=0 同一 8B 块，原本可命中，但因 2 路组相联遭遇第 3 个同组块 Tag=2 发生抖动淘汰（冲突缺失）。'
          : `块内偏移 Off=${off} 用于块内选字节，组号 Set=${setIdx} 定位行组，Tag=${tag} 并行比较两路。`,
        codeLine: `addr=0x${addr.toString(16).padStart(2, '0')} -> (T=${tag}, S=${setIdx}, O=${off}) -> ${outcome}`,
        svg: renderAddrSplitSvg(`0x${addr.toString(16).toUpperCase().padStart(2, '0')}`, [['Tag', String(tag), '#9B4A2A'], ['Set', String(setIdx), '#204E7A'], ['Off', String(off), '#135D56']], snap),
      });
    });
    return steps;
  }

  function renderAddrSplitSvg(head, parts, rightNote) {
    const W = 520, H = 122;
    let body = `<text x="16" y="28" font-size="13" font-weight="700" fill="#162838">${esc(head)}</text>`;
    let x = 16;
    const widths = parts.length === 2 ? [140, 180] : [100, 100, 100];
    parts.forEach((p, idx) => {
      const w = widths[idx];
      body += `<rect x="${x}" y="42" width="${w}" height="46" rx="6" fill="#f8fafc" stroke="${p[2]}" stroke-width="1.8"/>`;
      body += `<text x="${x + w / 2}" y="60" text-anchor="middle" font-size="11" font-weight="700" fill="${p[2]}">${esc(p[0])}</text>`;
      body += `<text x="${x + w / 2}" y="79" text-anchor="middle" font-size="13" font-weight="700" fill="#162838">${esc(p[1])}</text>`;
      x += w + 8;
    });
    body += `<text x="16" y="110" font-size="12" font-weight="700" fill="#135D56">${esc(rightNote)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="地址划分与状态图">${body}</svg>`;
  }

  // (f) CO20: 5-Stage Pipeline Space-Time Diagram & Data Hazards (Forwarding vs Load-Use Stall)
  function simPipeline(preset) {
    const useForwarding = preset !== 'no_forward';
    // Classic 408 Load-Use + ALU-ALU sequence:
    // I1: LW  R1, 0(R2)   (produces R1 at end of MEM)
    // I2: ADD R3, R1, R4  (needs R1 at EX -> RAW on R1! With forwarding: 1 stall; without forwarding: 2 stalls if WB-ID split)
    // I3: SUB R5, R3, R6  (needs R3 at EX -> RAW on R3! With forwarding: 0 stall; without forwarding: 2 stalls)
    const rows = useForwarding
      ? [
        { name: 'I1: LW R1,0(R2)', cells: ['IF', 'ID', 'EX', 'MEM', 'WB', '', '', ''] },
        { name: 'I2: ADD R3,R1,R4', cells: ['', 'IF', 'ID', 'STALL', 'EX', 'MEM', 'WB', ''] },
        { name: 'I3: SUB R5,R3,R6', cells: ['', '', 'IF', 'STALL', 'ID', 'EX', 'MEM', 'WB'] },
      ]
      : [
        { name: 'I1: LW R1,0(R2)', cells: ['IF', 'ID', 'EX', 'MEM', 'WB', '', '', '', '', ''] },
        { name: 'I2: ADD R3,R1,R4', cells: ['', 'IF', 'STALL', 'STALL', 'ID', 'EX', 'MEM', 'WB', '', ''] },
        { name: 'I3: SUB R5,R3,R6', cells: ['', '', '', '', 'IF', 'STALL', 'STALL', 'ID', 'EX', 'WB'] },
      ];
    const totalCycles = rows[0].cells.length;
    const checkpoints = useForwarding ? [2, 4, 5, 6, 8] : [2, 4, 5, 8, 10];
    const explanations = useForwarding
      ? [
        {
          title: '时钟周期 1–2：I1 取指/译码，I2 取指',
          pred: 'I1 是 Load 指令（LW R1），I2 紧接着读 R1（ADD R3,R1,R4）。即使有旁路转发，I2 能否 0 停顿执行 EX？',
          opts: ['不能！Load 数据直到 MEM 末才出来，必须插入 1 个气泡（Load-Use 冒险）', '可以，靠转发完全 0 停顿'],
          ans: 0,
          detail: 'Load-Use 冒险是 408 计组最高频考点：LW 在周期 4（MEM 末）才读出 R1，而 I2 若不阻塞会在周期 4 就要进入 EX，时间来不及，必须停顿 1 拍！',
        },
        {
          title: '时钟周期 4：I1 处于 MEM，I2 与 I3 插入 1 拍气泡（STALL）',
          pred: '周期 4 结束时 I1 的 MEM 级读出 R1，周期 5 的 I2(EX) 如何拿到 R1？',
          opts: ['通过 MEM/WB → EX 旁路转发直接传入 ALU', '必须等到周期 6 才读寄存器堆'],
          ans: 0,
          detail: '阻塞 1 拍后，周期 4 末 MEM 结果直接转发给周期 5 的 I2(EX)，不再需要等待 WB 写完。',
        },
        {
          title: '时钟周期 5：MEM→EX 旁路转发生效，I2 进入 EX',
          pred: 'I3(SUB R5,R3,R6) 紧跟在 I2 后依赖 R3。I2 是 ALU 指令，I3 需要再插气泡吗？',
          opts: ['不需要！周期 5 末 EX 级就算出 R3，经 EX/MEM → EX 转发直供周期 6 的 I3(EX)', '需要再停顿 1 拍'],
          ans: 0,
          detail: 'ALU-ALU 型 RAW 冒险在支持旁路转发的 5 级流水线中可实现 0 停顿！',
        },
        {
          title: '时钟周期 6：EX→EX 旁路转发生效，I3 零停顿进入 EX',
          pred: '有旁路转发时，这 3 条指令全部执行完毕总共需要多少个时钟周期？',
          opts: ['8 个时钟周期（理想 7 拍 + Load-Use 1 拍停顿）', '10 个时钟周期'],
          ans: 0,
          detail: '3 条指令理想周期 = 5 + (3 - 1) = 7 拍，加上不可消除的 1 拍 Load-Use 停顿 = 8 拍。',
        },
        {
          title: '终态（周期 8）：全部 3 条指令完成，总周期 = 8',
          pred: '除了插入气泡，编译器还可以用什么手段进一步消除这 1 拍 Load-Use 停顿？',
          opts: ['指令调度（在 LW 和 ADD 之间塞入 1 条无关指令）', '把时钟频率减半'],
          ans: 0,
          detail: '对比记忆：无转发需 10 周期，加转发降至 8 周期，再配合编译指令调度可降至理论最优 7 周期。',
        },
      ]
      : [
        {
          title: '无旁路转发 · 周期 1–2：I1 进入 ID，I2 取指',
          pred: '无旁路转发且支持“前半拍写 WB、后半拍读 ID”时，I2(ID) 必须等到 I1 哪一拍才能读出正确 R1？',
          opts: ['周期 5（与 I1 的 WB 同拍：前半拍写、后半拍读），故停顿 2 拍', '周期 3 即可直接读'],
          ans: 0,
          detail: '无转发时只能走寄存器堆：I1 周期 5 前半拍写回 R1，I2 最早周期 5 后半拍译码读 R1，因此在周期 3–4 停顿 2 拍。',
        },
        {
          title: '周期 3–4：I2 遭遇 2 拍数据冒险停顿（STALL）',
          pred: 'I2 停顿期间，I3 能否越过 I2 先译码？',
          opts: ['不能（顺序发射流水线中后继指令同步阻塞）', '可以'],
          ans: 0,
          detail: '按序流水线中，前序指令在 ID 阻塞会冻结 PC 和 IF/ID 锁存器。',
        },
        {
          title: '周期 5：I1(WB) 前半拍写回，I2(ID) 后半拍读出 R1',
          pred: '随后 I3 依赖 I2 算出的 R3，无转发下 I3 还需停顿几拍？',
          opts: ['同样停顿 2 拍（等 I2 到周期 8 的 WB）', '0 拍'],
          ans: 0,
          detail: '没有 EX→EX 转发，I3 同样得等到 I2 进入 WB 才能在 ID 读到新 R3。',
        },
        {
          title: '周期 8：I2(WB) 写回 R3，I3(ID) 终于读出 R3',
          pred: '无转发模式下，3 条指令总共消耗多少个时钟周期？',
          opts: ['10 个时钟周期（比有转发多花 2 拍）', '7 个时钟周期'],
          ans: 0,
          detail: '2 次 RAW 冒险各导致 2 拍停顿，总计 7 + 4 - 1 = 10 周期（注意周期 10 为 I3 的 WB）。',
        },
        {
          title: '终态（周期 10）：全部完成（对比转发模式 8 周期）',
          pred: '无转发 10 周期 vs 有转发 8 周期，核心收益来自哪里？',
          opts: ['EX→EX 与 MEM→EX 转发，分别省去 2 拍（ALU-ALU）和 1 拍（Load-Use）', '缩短了单拍周期'],
          ans: 0,
          detail: '408 必考对比：支持前半拍写后半拍读时，无转发 RAW 停 2 拍；有转发时 ALU-ALU 停 0 拍、Load-Use 停 1 拍。',
        },
      ];

    return checkpoints.map((cyc, idx) => ({
      title: explanations[idx].title,
      action: `当前推进至时钟周期 C${cyc}/${totalCycles}（${useForwarding ? '开启旁路转发' : '关闭旁路转发'}）`,
      predictPrompt: explanations[idx].pred,
      predictOptions: explanations[idx].opts,
      predictAnswer: explanations[idx].ans,
      stateSummary: `周期 C1..C${cyc} 已展开 | 策略：${useForwarding ? '有转发（总 8 拍）' : '无转发（总 10 拍）'}`,
      detail: explanations[idx].detail,
      codeLine: `Cycle = ${cyc}/${totalCycles} | forwarding = ${useForwarding}`,
      svg: renderPipelineSvg(rows, cyc),
    }));
  }

  function renderPipelineSvg(rows, maxCyc) {
    const W = 520, H = 136;
    const cols = rows[0].cells.length;
    const left = 112, cw = Math.floor((W - left - 12) / cols);
    let body = '';
    for (let c = 1; c <= cols; c++) {
      body += `<text x="${left + (c - 1) * cw + cw / 2}" y="20" text-anchor="middle" font-size="10.5" font-weight="700" fill="${c <= maxCyc ? '#204E7A' : '#94a3b8'}">C${c}</text>`;
    }
    rows.forEach((r, ri) => {
      const y = 30 + ri * 32;
      body += `<text x="8" y="${y + 18}" font-size="10.5" font-weight="700" fill="#162838">${esc(r.name)}</text>`;
      r.cells.forEach((st, ci) => {
        const x = left + ci * cw;
        const active = (ci + 1) <= maxCyc && st;
        const isStall = st === 'STALL';
        const fill = !active ? '#f8fafc' : isStall ? '#fdecec' : '#e6f2ef';
        const stroke = !active ? '#e2e8f0' : isStall ? '#b8322a' : '#135D56';
        body += `<rect x="${x + 1}" y="${y}" width="${cw - 3}" height="26" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`;
        if (active) {
          body += `<text x="${x + cw / 2}" y="${y + 17}" text-anchor="middle" font-size="10" font-weight="700" fill="${isStall ? '#b8322a' : '#135D56'}">${isStall ? '泡' : st}</text>`;
        }
      });
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="五级流水线时空图">${body}</svg>`;
  }

  // (g) U04-U06: Banker's Safety Algorithm & Producer-Consumer PV Semaphore Order
  function simOsSyncBanker(preset) {
    if (preset === 'pv') {
      // Classic Producer-Consumer buffer=1 (empty=1, full=0, mutex=1) — Show why P(empty) MUST precede P(mutex)!
      return [
        {
          title: '初始态：生产者-消费者单缓冲区（empty=1, full=0, mutex=1）',
          action: '两个同步信号量 empty=1, full=0，互斥信号量 mutex=1',
          predictPrompt: '生产者代码中，P(empty) 和 P(mutex) 能否互换写成先 P(mutex) 再 P(empty)？',
          predictOptions: ['绝对不能！缓冲区满时生产者占着 mutex 等 empty，消费者拿不到 mutex 释放空位，立即死锁！', '可以，只要成对 V 释放就行'],
          predictAnswer: 0,
          stateSummary: 'empty=1, full=0, mutex=1 | 缓冲槽：[空]',
          detail: '408 操作系统 PV 题第一铁律：同步 P 操作（P(empty)/P(full)）必须在互斥 P(mutex) 之前；V 操作顺序则不导致死锁。',
          codeLine: 'Producer: P(empty) -> P(mutex) -> put -> V(mutex) -> V(full)',
          svg: renderBarTableSvg(['empty', 'full', 'mutex'], [1, 0, 1], '正确顺序：先同步 P，后互斥 P'),
        },
        {
          title: '生产者执行 P(empty) → P(mutex) → 放入数据',
          action: 'empty: 1→0，mutex: 1→0，向缓冲区写入数据 item1',
          predictPrompt: '此时消费者若抢占 CPU 执行 P(full)，会发生什么？',
          predictOptions: ['full==0 减为 -1，消费者阻塞挂起等待生产者 V(full)', '消费者直接读出半成品数据'],
          predictAnswer: 0,
          stateSummary: 'empty=0, full=0, mutex=0 | 缓冲槽：[item1] | 临界区被生产者持有',
          detail: '即使发生进程切换，消费者会卡在 P(full) 处，绝不破坏临界区数据完整性。',
          codeLine: 'empty=0; mutex=0; buffer[0] = item1;',
          svg: renderBarTableSvg(['empty', 'full', 'mutex'], [0, 0, 0], '生产者写缓冲中'),
        },
        {
          title: '生产者执行 V(mutex) → V(full)',
          action: 'mutex: 0→1（释放互斥锁），full: 0→1（通知有产品可读）',
          predictPrompt: '此时缓冲区已满（empty=0, full=1）。若生产者再次到来执行 P(empty)，结果如何？',
          predictOptions: ['empty 减为 -1，生产者在拿到 mutex 之前就阻塞，因此不会锁死消费者！', '生产者占着 mutex 死锁'],
          predictAnswer: 0,
          stateSummary: 'empty=0, full=1, mutex=1 | 缓冲槽：[item1]',
          detail: '正因为先做了 P(empty)，缓冲区满时生产者不会占用 mutex，消费者可顺利进入临界区取走 item1。',
          codeLine: 'V(mutex); V(full); // mutex=1, full=1',
          svg: renderBarTableSvg(['empty', 'full', 'mutex'], [0, 1, 1], '可安全消费 item1'),
        },
        {
          title: '消费者执行 P(full) → P(mutex) → 取走 → V(mutex) → V(empty)',
          action: 'full: 1→0，取出 item1，释放 mutex=1 并 V(empty) 使 empty: 0→1',
          predictPrompt: '一轮完整生产-消费结束后，信号量 (empty, full, mutex) 回到什么值？',
          predictOptions: ['回到初始态 (1, 0, 1)，且全程零死锁', '变成 (0, 0, 0)'],
          predictAnswer: 0,
          stateSummary: '终态：empty=1, full=0, mutex=1 | 缓冲槽：[空] | 循环安全',
          detail: '口诀总结：夹紧临界区的 P(mutex) 尽量靠里，同步 P 放外面！',
          codeLine: 'Consumer: P(full) -> P(mutex) -> take -> V(mutex) -> V(empty)',
          svg: renderBarTableSvg(['empty', 'full', 'mutex'], [1, 0, 1], '一轮安全闭环完成'),
        },
      ];
    }

    // Default: Banker's Algorithm Safety Check (deterministic 3 processes P0, P1, P2, 3 resources A,B,C)
    const alloc = [[1, 0, 1], [2, 1, 0], [0, 1, 2]];
    const need = [[2, 2, 1], [0, 1, 1], [3, 0, 1]];
    let work = [1, 1, 1];
    const finish = [false, false, false];
    const seq = [];
    const steps = [{
      title: '初始态：银行家安全性检查（Work = Available = [1, 1, 1]）',
      action: 'Need: P0=[2,2,1], P1=[0,1,1], P2=[3,0,1]；扫描谁满足 Need ≤ Work',
      predictPrompt: '初始 Work=[1,1,1] 下，P0、P1、P2 中哪个进程满足 Need ≤ Work 可以先完成？',
      predictOptions: ['仅 P1（Need=[0,1,1] ≤ [1,1,1]）', 'P0 和 P2 都可以'],
      predictAnswer: 0,
      stateSummary: `Work=[${work.join(',')}] | Finish=[F,F,F] | 安全序列：[]`,
      detail: '安全性算法规则：找一个 Finish[i]==false 且 Need[i] ≤ Work 的进程，假设其完成并回收 Allocation[i] 至 Work。',
      codeLine: 'Work = Available = [1, 1, 1]; Finish = [F, F, F];',
      svg: renderBankerSvg(work, alloc, need, finish, -1, seq),
    }];

    for (let round = 0; round < 3; round++) {
      let picked = -1;
      for (let i = 0; i < 3; i++) {
        if (!finish[i] && need[i].every((v, r) => v <= work[r])) {
          picked = i;
          break;
        }
      }
      if (picked < 0) break;
      const beforeWork = work.slice();
      work = work.map((v, r) => v + alloc[picked][r]);
      finish[picked] = true;
      seq.push(`P${picked}`);
      const nextCand = [0, 1, 2].filter(i => !finish[i] && need[i].every((v, r) => v <= work[r]));
      steps.push({
        title: `第 ${round + 1} 轮：选中 P${picked} 完成并回收 Allocation=[${alloc[picked].join(',')}]`,
        action: `Need[P${picked}]=[${need[picked].join(',')}] ≤ Work=[${beforeWork.join(',')}] → 新 Work = [${work.join(',')}]`,
        predictPrompt: nextCand.length
          ? `回收后 Work=[${work.join(',')}]，下一轮满足 Need ≤ Work 的进程是谁？`
          : '全部 3 个进程 Finish 均为 True，当前系统是否处于安全状态？',
        predictOptions: nextCand.length
          ? [`P${nextCand[0]}（Need=[${need[nextCand[0]].join(',')}]）`, `无进程可满足（死锁）`]
          : [`安全！安全序列为 <${seq.join(', ')}>`, '不安全'],
        predictAnswer: 0,
        stateSummary: `Work=[${work.join(',')}] | Finish=[${finish.map(f => f ? 'T' : 'F').join(',')}] | 序列=<${seq.join(',')}>`,
        detail: nextCand.length
          ? `回收 P${picked} 已占资源后，可用资源增至 [${work.join(',')}]，解锁了后续进程。`
          : `全部进程均能顺利完成，找到安全序列 <${seq.join(', ')}>！注意：安全状态一定不死锁，但不安全状态只是“可能”死锁而非一定立即死锁。`,
        codeLine: `Work += Alloc[P${picked}] -> [${work.join(',')}]; Finish[P${picked}] = true;`,
        svg: renderBankerSvg(work.slice(), alloc, need, finish.slice(), picked, seq.slice()),
      });
    }
    return steps;
  }

  function renderBarTableSvg(names, vals, note) {
    const W = 520, H = 122;
    let body = '';
    names.forEach((n, i) => {
      const x = 44 + i * 150;
      body += `<rect x="${x}" y="26" width="122" height="54" rx="8" fill="${vals[i] > 0 ? '#eef5f3' : '#fff4dc'}" stroke="${vals[i] > 0 ? '#135D56' : '#9B4A2A'}" stroke-width="1.6"/>`;
      body += `<text x="${x + 61}" y="48" text-anchor="middle" font-size="12" font-weight="700" fill="#64748b">${esc(n)}</text>`;
      body += `<text x="${x + 61}" y="70" text-anchor="middle" font-size="18" font-weight="700" fill="#162838">${vals[i]}</text>`;
    });
    body += `<text x="260" y="106" text-anchor="middle" font-size="12" font-weight="700" fill="#204E7A">${esc(note)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="信号量状态图">${body}</svg>`;
  }

  function renderBankerSvg(work, alloc, need, finish, picked, seq) {
    const W = 520, H = 142;
    let body = `<text x="16" y="22" font-size="12" font-weight="700" fill="#135D56">Work = [${work.join(', ')}]   安全序列：&lt;${seq.join(', ') || '待生成'}&gt;</text>`;
    ['P0', 'P1', 'P2'].forEach((p, i) => {
      const y = 34 + i * 34;
      const fill = finish[i] ? '#e6f2ef' : (i === picked ? '#fff4dc' : '#f8fafc');
      const stroke = finish[i] ? '#135D56' : '#cbd5e1';
      body += `<rect x="16" y="${y}" width="488" height="28" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="1.4"/>`;
      body += `<text x="34" y="${y + 18}" font-size="12" font-weight="700" fill="#162838">${p}</text>`;
      body += `<text x="110" y="${y + 18}" font-size="11.5" fill="#204E7A">Alloc=[${alloc[i].join(',')}]</text>`;
      body += `<text x="245" y="${y + 18}" font-size="11.5" fill="#9B4A2A">Need=[${need[i].join(',')}]</text>`;
      body += `<text x="395" y="${y + 18}" font-size="11.5" font-weight="700" fill="${finish[i] ? '#135D56' : '#64748b'}">Finish=${finish[i] ? 'True' : 'False'}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="银行家算法状态表">${body}</svg>`;
  }

  // (h) CN06 / CN17: TCP Reno Congestion Control (cwnd / ssthresh) & GBN/SR Sliding Window
  function simNetWindowTcp(preset) {
    if (preset === 'gbn_sr') {
      // 3-bit sequence number (0..7, total 8 seqs): compare GBN max W_T=7 vs SR max W_T=W_R=4
      return [
        {
          title: '序号空间：3 位序号（0~7，共 2³ = 8 个序号）',
          action: '比较 GBN（W_R=1）与 SR（W_R>1）的发送窗口上限，并演示帧 1 丢失的差异',
          predictPrompt: '3 位序号空间（共 8 个序号）下，GBN 与 SR 的最大发送窗口分别是多少？',
          predictOptions: ['GBN 最大 7（2ⁿ - 1）；SR 最大 4（2ⁿ⁻¹）', '两者都是 8'],
          predictAnswer: 0,
          stateSummary: '3-bit seq (0..7) | GBN: W_T≤7, W_R=1 | SR: W_T+W_R≤8 且 W_R≤W_T ⇒ W_T≤4',
          detail: '若窗口超限，发送方重传旧帧会被接收方误判为新一轮新帧！这是 408 计网选择题必考点。',
          codeLine: 'GBN: W_T <= 2^n - 1 (7) | SR: W_T <= 2^(n-1) (4)',
          svg: renderWindowSvg(0, 4, [0, 1, 2, 3], -1, '发送帧 0,1,2,3 (窗口 W_T=4)'),
        },
        {
          title: '发送 0,1,2,3；帧 0 到达，帧 1 丢失，帧 2 与帧 3 到达',
          action: '接收方收到帧 0 回 ACK0；因帧 1 丢失，帧 2 和帧 3 失序到达',
          predictPrompt: '面对失序到达的帧 2 和帧 3，GBN 接收方与 SR 接收方分别怎么处理？',
          predictOptions: ['GBN 直接丢弃帧 2/3 并重复发 ACK0；SR 缓存帧 2/3 并单独确认 ACK2/ACK3', '两者都会缓存帧 2 和帧 3'],
          predictAnswer: 0,
          stateSummary: '帧 0 已确认 | 帧 1 丢失 | 帧 2,3 到达：GBN 丢弃 vs SR 缓存',
          detail: 'GBN 接收窗口只有 1（只认期望序号 1），故丢弃后续全部失序帧；SR 接收窗口=4，把帧 2、3 缓存起来。',
          codeLine: 'GBN: discard 2,3; send ACK0 | SR: buffer 2,3; send ACK2,ACK3',
          svg: renderWindowSvg(1, 4, [1, 2, 3], 1, '帧1丢失：GBN丢2,3 vs SR缓存2,3'),
        },
        {
          title: '帧 1 超时重传与窗口前移',
          action: 'GBN 重传 1,2,3 三帧；SR 仅单独重传帧 1 一帧！帧 1 到达后 SR 窗口一次前移至 4',
          predictPrompt: '若仅丢失 1 帧，GBN 与 SR 的重传次数对比及窗口最终左边界分别是？',
          predictOptions: ['GBN 重传 1,2,3（3 帧），SR 仅重传 1（1 帧）；补齐后左边界均滑到 4', 'SR 也必须重传 1,2,3'],
          predictAnswer: 0,
          stateSummary: '终态：帧 0..3 全部交付，窗口左边界推进至 4 | SR 省去 2 次冗余重传',
          detail: '记忆核心：GBN=累积确认+后退N帧重传；SR=逐帧独立确认+选择性单帧重传+接收方缓存。',
          codeLine: 'GBN retransmit [1,2,3] | SR retransmit [1] -> base = 4',
          svg: renderWindowSvg(4, 4, [4, 5, 6, 7], -1, '补齐交付！窗口滑至 [4,5,6,7]'),
        },
      ];
    }

    // Default: Deterministic TCP Reno cwnd & ssthresh trace (MSS units)
    // Start: rtt 0: cwnd=1, ssthresh=16 -> slow start (1,2,4,8,16) -> CA (17,18,19,20)
    // Event at rtt 8 (cwnd=20): 3 dup ACKs -> Fast Recovery (ssthresh=10, cwnd=10 -> CA 11,12)
    // Event at rtt 11 (cwnd=12): Timeout -> ssthresh=6, cwnd=1 (Slow Start 1,2,4,6)
    const trace = [
      { rtt: 0, cwnd: 1, ssthresh: 16, phase: '慢开始', event: '连接建立初始态' },
      { rtt: 1, cwnd: 2, ssthresh: 16, phase: '慢开始', event: '指数增长 ×2' },
      { rtt: 2, cwnd: 4, ssthresh: 16, phase: '慢开始', event: '指数增长 ×2' },
      { rtt: 3, cwnd: 8, ssthresh: 16, phase: '慢开始', event: '指数增长 ×2' },
      { rtt: 4, cwnd: 16, ssthresh: 16, phase: '达阈值→拥塞避免', event: 'cwnd == ssthresh(16)' },
      { rtt: 5, cwnd: 17, ssthresh: 16, phase: '拥塞避免', event: '加法增大 +1' },
      { rtt: 6, cwnd: 18, ssthresh: 16, phase: '拥塞避免', event: '加法增大 +1' },
      { rtt: 7, cwnd: 19, ssthresh: 16, phase: '拥塞避免', event: '加法增大 +1' },
      { rtt: 8, cwnd: 20, ssthresh: 16, phase: '收到 3 个冗余 ACK', event: '触发快重传与快恢复！' },
      { rtt: 9, cwnd: 10, ssthresh: 10, phase: '快恢复→拥塞避免', event: 'ssthresh=20/2=10, cwnd=10' },
      { rtt: 10, cwnd: 11, ssthresh: 10, phase: '拥塞避免', event: '加法增大 +1' },
      { rtt: 11, cwnd: 12, ssthresh: 10, phase: '发生超时 Timeout', event: '重度拥塞！' },
      { rtt: 12, cwnd: 1, ssthresh: 6, phase: '回退慢开始', event: 'ssthresh=12/2=6, cwnd=1' },
      { rtt: 13, cwnd: 2, ssthresh: 6, phase: '慢开始', event: '指数增长 ×2' },
      { rtt: 14, cwnd: 4, ssthresh: 6, phase: '慢开始', event: '指数增长 ×2' },
      { rtt: 15, cwnd: 6, ssthresh: 6, phase: '达新阈值→拥塞避免', event: 'min(8, ssthresh=6)=6' },
    ];
    const keyIdx = [0, 4, 8, 9, 11, 12, 15];
    const prompts = [
      ['慢开始阶段每过 1 RTT cwnd 翻倍，到达 ssthresh=16 需要几个 RTT？', ['4 个 RTT（1→2→4→8→16）', '15 个 RTT'], 0],
      ['到达 cwnd=16 == ssthresh 后，第 5 个 RTT 时 cwnd 变为多少？', ['17（转入拥塞避免，每 RTT 线性 +1）', '32（继续翻倍）'], 0],
      ['在 cwnd=20 时收到 3 个重复 ACK（快重传/快恢复），新 ssthresh 和 cwnd 分别是？', ['ssthresh=10, cwnd=10（折半后直接进拥塞避免，不降到 1！）', 'ssthresh=10, cwnd=1'], 0],
      ['快恢复后从 cwnd=10 按加法增大到 12，若此时发生超时（Timeout），会怎么变？', ['ssthresh = 12/2 = 6，cwnd 直接重置为 1 并回慢开始', 'cwnd 减半为 6'], 0],
      ['超时后 cwnd 跌回 1，新 ssthresh=6，下一拍进入什么阶段？', ['慢开始阶段（1→2→4→6）', '直接拥塞避免'], 0],
      ['慢开始从 4 再翻倍本是 8，但 ssthresh=6，因此 RTT=15 时 cwnd 应取多少？', ['6（不超过 ssthresh，随即切入拥塞避免）', '8'], 0],
      ['全过程对比：3 个重复 ACK 与 超时（Timeout）在 TCP Reno 中的核心区别是？', ['3 dup ACK 仅折半进拥塞避免（快恢复）；Timeout 重置 cwnd=1 回慢开始', '两者都重置 cwnd=1'], 0],
    ];
    return keyIdx.map((ti, idx) => {
      const pt = trace[ti];
      return {
        title: `RTT=${pt.rtt}：cwnd=${pt.cwnd} MSS, ssthresh=${pt.ssthresh}（${pt.phase}）`,
        action: pt.event,
        predictPrompt: prompts[idx][0],
        predictOptions: prompts[idx][1],
        predictAnswer: prompts[idx][2],
        stateSummary: `RTT=${pt.rtt} | cwnd=${pt.cwnd} MSS | ssthresh=${pt.ssthresh} MSS | 阶段：${pt.phase}`,
        detail: ti === 15
          ? '完整演进验证：慢开始(×2) → 拥塞避免(+1) → 3 dup ACK 快恢复(折半) → 超时(折半且 cwnd=1) → 慢开始封顶于新 ssthresh=6！'
          : `规则：cwnd < ssthresh 慢开始翻倍；cwnd ≥ ssthresh 拥塞避免 +1；3-dup-ACK 令 ssthresh=cwnd/2, cwnd=ssthresh；超时令 ssthresh=cwnd/2, cwnd=1。`,
        codeLine: `RTT=${pt.rtt}: cwnd=${pt.cwnd}, ssthresh=${pt.ssthresh} // ${pt.phase}`,
        svg: renderTcpSvg(trace.slice(0, ti + 1)),
      };
    });
  }

  function renderWindowSvg(base, winSize, sent, lost, note) {
    const W = 520, H = 128;
    let body = '';
    for (let i = 0; i < 8; i++) {
      const x = 36 + i * 56;
      const inWin = i >= base && i < base + winSize;
      const isLost = i === lost;
      const fill = isLost ? '#fdecec' : i < base ? '#e6f2ef' : inWin ? '#fff4dc' : '#f8fafc';
      const stroke = isLost ? '#b8322a' : i < base ? '#135D56' : inWin ? '#9B4A2A' : '#cbd5e1';
      body += `<rect x="${x}" y="34" width="46" height="44" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${inWin ? 2 : 1.3}"/>`;
      body += `<text x="${x + 23}" y="61" text-anchor="middle" font-size="14" font-weight="700" fill="#162838">${i}</text>`;
      if (isLost) body += `<text x="${x + 23}" y="25" text-anchor="middle" font-size="10.5" font-weight="700" fill="#b8322a">丢失</text>`;
      else if (i < base) body += `<text x="${x + 23}" y="25" text-anchor="middle" font-size="10" fill="#135D56">已确</text>`;
    }
    const wx = 32 + base * 56;
    const ww = winSize * 56 - 2;
    body += `<rect x="${wx}" y="30" width="${ww}" height="52" rx="8" fill="none" stroke="#204E7A" stroke-width="2" stroke-dasharray="5 3"/>`;
    body += `<text x="260" y="108" text-anchor="middle" font-size="12" font-weight="700" fill="#204E7A">${esc(note)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="滑动窗口状态图">${body}</svg>`;
  }

  function renderTcpSvg(points) {
    const W = 520, H = 148;
    const ox = 42, oy = 120, gw = 450, gh = 96;
    const xOf = rtt => ox + (rtt / 15) * gw;
    const yOf = cwnd => oy - (cwnd / 22) * gh;
    let body = `<line x1="${ox}" y1="${oy}" x2="${ox + gw}" y2="${oy}" stroke="#64748b" stroke-width="1.4"/>`;
    body += `<line x1="${ox}" y1="20" x2="${ox}" y2="${oy}" stroke="#64748b" stroke-width="1.4"/>`;
    body += `<text x="8" y="26" font-size="10" fill="#64748b">cwnd</text><text x="${ox + gw - 16}" y="${oy + 16}" font-size="10" fill="#64748b">RTT</text>`;
    const last = points[points.length - 1];
    // ssthresh dashed line at current threshold
    const sy = yOf(last.ssthresh);
    body += `<line x1="${ox}" y1="${sy}" x2="${ox + gw}" y2="${sy}" stroke="#9B4A2A" stroke-width="1.2" stroke-dasharray="4 3"/>`;
    body += `<text x="${ox + gw - 6}" y="${sy - 4}" text-anchor="end" font-size="10" font-weight="700" fill="#9B4A2A">ssthresh=${last.ssthresh}</text>`;
    const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.rtt).toFixed(1)} ${yOf(p.cwnd).toFixed(1)}`).join(' ');
    body += `<path d="${d}" fill="none" stroke="#204E7A" stroke-width="2.2"/>`;
    points.forEach(p => {
      const cx = xOf(p.rtt), cy = yOf(p.cwnd);
      body += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="${p === last ? '#b8322a' : '#135D56'}"/>`;
    });
    body += `<text x="${xOf(last.rtt).toFixed(1)}" y="${Math.max(18, yOf(last.cwnd) - 8).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#b8322a">${last.cwnd}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="TCP 拥塞窗口 cwnd 演进图">${body}</svg>`;
  }

  /* ============================================================================
   * 1b. Math Visual Lab: m08_integral_meaning ("积分不是一个结果吗？")
   *     f(t) = t - 1 on [0, 3], exact F(x) = 0.5*x^2 - x, fixed ∫_0^3 = 1.5
   * ========================================================================== */
  function computeIntegralState(xRaw, hRaw) {
    const x = Math.max(0, Math.min(3, Math.round(Number(xRaw || 0) * 10) / 10));
    const h = Math.max(0.05, Math.min(0.5, Number(hRaw || 0.2)));
    const fx = Math.round((x - 1) * 1000) / 1000;
    const Fx = Math.round((0.5 * x * x - x) * 10000) / 10000;
    const negEnd = Math.min(x, 1);
    const negArea = Math.round((0.5 * negEnd * negEnd - negEnd) * 10000) / 10000; // <= 0
    const posArea = x > 1 ? Math.round((0.5 * (x - 1) * (x - 1)) * 10000) / 10000 : 0; // >= 0
    const xNext = Math.min(3, Math.round((x + h) * 1000) / 1000);
    const dh = Math.round((xNext - x) * 1000) / 1000;
    const FNext = Math.round((0.5 * xNext * xNext - xNext) * 10000) / 10000;
    const dF = Math.round((FNext - Fx) * 10000) / 10000;
    const approxStrip = Math.round((fx * dh) * 10000) / 10000;
    const avgSlope = dh > 0 ? Math.round((dF / dh) * 1000) / 1000 : fx;
    return {
      x, h: dh, fx, Fx, negArea, posArea,
      fixedDefinite03: 1.5,
      dF, approxStrip, avgSlope,
      monoNote: x < 1 ? 'f(x)<0 → 正在累减负面积，F(x) 递减'
        : x === 1 ? 'f(1)=0 → 负面积累完、正面积将启，F(x) 取极小值 -0.5'
        : 'f(x)>0 → 正在累加正面积，F(x) 递增',
    };
  }

  function renderIntegralInteractiveSvg(st, showFamily) {
    const W = 540, H = 186;
    // Left panel: y = f(t) = t - 1 on t in [0, 3], y in [-1.5, 2.5]
    const lx0 = 36, ly0 = 114, lw = 216, lh = 136; // ly0 is y=0
    const tx = t => lx0 + (t / 3) * lw;
    const fy = y => ly0 - (y / 2.5) * 86;
    let body = `<rect x="4" y="4" width="262" height="178" rx="8" fill="#fbfcfd" stroke="#d9e4ec" stroke-width="1"/>`;
    body += `<text x="14" y="21" font-size="11.5" font-weight="700" fill="#135D56">① 被积函数 f(t) = t − 1（有向面积）</text>`;
    body += `<line x1="${lx0}" y1="${ly0}" x2="${lx0 + lw + 6}" y2="${ly0}" stroke="#64748b" stroke-width="1.2"/>`;
    body += `<line x1="${lx0}" y1="30" x2="${lx0}" y2="162" stroke="#64748b" stroke-width="1.2"/>`;
    // Negative shaded polygon on [0, min(x, 1)]
    const nEnd = Math.min(st.x, 1);
    if (nEnd > 0) {
      body += `<polygon points="${tx(0)},${ly0} ${tx(0)},${fy(-1)} ${tx(nEnd)},${fy(nEnd - 1)} ${tx(nEnd)},${ly0}" fill="rgba(180,83,9,0.28)"/>`;
    }
    // Positive shaded polygon on [1, x]
    if (st.x > 1) {
      body += `<polygon points="${tx(1)},${ly0} ${tx(st.x)},${fy(st.x - 1)} ${tx(st.x)},${ly0}" fill="rgba(19,93,86,0.28)"/>`;
    }
    // Narrow strip [x, x+h]
    if (st.h > 0) {
      const yTop = Math.min(ly0, fy(st.fx));
      const hPx = Math.max(2, Math.abs(fy(st.fx) - ly0));
      body += `<rect x="${tx(st.x).toFixed(1)}" y="${yTop.toFixed(1)}" width="${Math.max(4, tx(st.x + st.h) - tx(st.x)).toFixed(1)}" height="${hPx.toFixed(1)}" fill="rgba(32,78,122,0.32)" stroke="#204E7A" stroke-width="1.2" stroke-dasharray="2 2"/>`;
    }
    // Line f(t)=t-1
    body += `<line x1="${tx(0)}" y1="${fy(-1)}" x2="${tx(3)}" y2="${fy(2)}" stroke="#135D56" stroke-width="2.2"/>`;
    body += `<line x1="${tx(st.x)}" y1="32" x2="${tx(st.x)}" y2="156" stroke="#9B4A2A" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    body += `<circle cx="${tx(st.x)}" cy="${fy(st.fx)}" r="4" fill="#9B4A2A"/>`;
    [0, 1, 2, 3].forEach(v => {
      body += `<text x="${tx(v)}" y="${ly0 + 13}" text-anchor="middle" font-size="9.5" fill="#64748b">${v}</text>`;
    });
    body += `<text x="14" y="175" font-size="10.5" font-weight="700" fill="#9B4A2A">负=${st.negArea.toFixed(2)}  正=+${st.posArea.toFixed(2)}  窄条≈${st.approxStrip.toFixed(2)}</text>`;

    // Right panel: F(x) = 0.5 x^2 - x (+ C family optional)
    const rx0 = 304, ry0 = 114, rw = 216;
    const rtx = t => rx0 + (t / 3) * rw;
    const rfy = y => ry0 - (y / 2.5) * 86;
    body += `<rect x="274" y="4" width="262" height="178" rx="8" fill="#fbfcfd" stroke="#d9e4ec" stroke-width="1"/>`;
    body += `<text x="284" y="21" font-size="11.5" font-weight="700" fill="#204E7A">② 变上限 F(x) = ∫₀ˣ (t−1)dt${showFamily ? ' 与 +C 族' : ''}</text>`;
    body += `<line x1="${rx0}" y1="${ry0}" x2="${rx0 + rw + 6}" y2="${ry0}" stroke="#64748b" stroke-width="1.2"/>`;
    body += `<line x1="${rx0}" y1="30" x2="${rx0}" y2="162" stroke="#64748b" stroke-width="1.2"/>`;
    const buildCurve = (cShift, maxX) => {
      const pts = [];
      for (let t = 0; t <= maxX + 1e-6; t += 0.1) {
        const y = 0.5 * t * t - t + cShift;
        pts.push(`${pts.length === 0 ? 'M' : 'L'} ${rtx(t).toFixed(1)} ${rfy(y).toFixed(1)}`);
      }
      return pts.join(' ');
    };
    if (showFamily) {
      body += `<path d="${buildCurve(0.8, 3)}" fill="none" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4 3"/>`;
      body += `<path d="${buildCurve(-0.6, 3)}" fill="none" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="4 3"/>`;
      body += `<text x="${rtx(2.7)}" y="${rfy(0.5 * 2.7 * 2.7 - 2.7 + 0.8) - 4}" font-size="9.5" fill="#64748b">+C₁</text>`;
      body += `<text x="${rtx(2.8)}" y="${rfy(0.5 * 2.8 * 2.8 - 2.8 - 0.6) + 12}" font-size="9.5" fill="#64748b">+C₂</text>`;
    }
    // Faint full F(x) guide + bold traced [0, x]
    body += `<path d="${buildCurve(0, 3)}" fill="none" stroke="#cbd5e1" stroke-width="1.5"/>`;
    if (st.x > 0) {
      body += `<path d="${buildCurve(0, st.x)}" fill="none" stroke="#204E7A" stroke-width="2.4"/>`;
    }
    // Tangent segment at x with slope f(x)
    const tx1 = Math.max(0, st.x - 0.35), tx2 = Math.min(3, st.x + 0.35);
    const ty1 = st.Fx + st.fx * (tx1 - st.x), ty2 = st.Fx + st.fx * (tx2 - st.x);
    body += `<line x1="${rtx(tx1).toFixed(1)}" y1="${rfy(ty1).toFixed(1)}" x2="${rtx(tx2).toFixed(1)}" y2="${rfy(ty2).toFixed(1)}" stroke="#9B4A2A" stroke-width="1.8"/>`;
    body += `<circle cx="${rtx(st.x).toFixed(1)}" cy="${rfy(st.Fx).toFixed(1)}" r="4.5" fill="#9B4A2A"/>`;
    [0, 1, 2, 3].forEach(v => {
      body += `<text x="${rtx(v)}" y="${ry0 + 13}" text-anchor="middle" font-size="9.5" fill="#64748b">${v}</text>`;
    });
    body += `<text x="284" y="175" font-size="10.5" font-weight="700" fill="#204E7A">F(${st.x.toFixed(1)})=${st.Fx.toFixed(2)}  切线斜率 F'(${st.x.toFixed(1)})=f(${st.x.toFixed(1)})=${st.fx.toFixed(1)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="定积分与变上限函数联动图">${body}</svg>`;
  }

  function renderXCubeCounterexampleSvg() {
    const W = 540, H = 166;
    const lx = 135, ly = 86, rx = 405, ry = 128;
    const pts1 = [], pts2 = [];
    for (let x = -1.4; x <= 1.401; x += 0.08) {
      pts1.push(`${pts1.length ? 'L' : 'M'} ${(lx + x * 72).toFixed(1)} ${(ly - x * x * x * 24).toFixed(1)}`);
      pts2.push(`${pts2.length ? 'L' : 'M'} ${(rx + x * 72).toFixed(1)} ${(ry - 3 * x * x * 16).toFixed(1)}`);
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="y=x³在x=0处严格递增反例图">
      <rect x="4" y="4" width="260" height="158" rx="8" fill="#fbfcfd" stroke="#d9e4ec"/>
      <text x="14" y="21" font-size="11.5" font-weight="700" fill="#135D56">反例函数：y = x³（在 ℝ 上严格递增！）</text>
      <line x1="25" y1="${ly}" x2="245" y2="${ly}" stroke="#64748b" stroke-width="1.1"/>
      <line x1="${lx}" y1="28" x2="${lx}" y2="148" stroke="#64748b" stroke-width="1.1"/>
      <path d="${pts1.join(' ')}" fill="none" stroke="#135D56" stroke-width="2.4"/>
      <line x1="${lx - 34}" y1="${ly}" x2="${lx + 34}" y2="${ly}" stroke="#9B4A2A" stroke-width="2"/>
      <circle cx="${lx}" cy="${ly}" r="4.5" fill="#b8322a"/>
      <text x="${lx + 8}" y="${ly - 8}" font-size="10.5" font-weight="700" fill="#b8322a">x=0 水平切线 f'(0)=0</text>
      <text x="14" y="154" font-size="10" fill="#162838">任取 x₁&lt;x₂ ⇒ x₁³&lt;x₂³（即使过 x=0 也绝不平躺）</text>

      <rect x="276" y="4" width="260" height="158" rx="8" fill="#fbfcfd" stroke="#d9e4ec"/>
      <text x="286" y="21" font-size="11.5" font-weight="700" fill="#204E7A">导函数：f'(x) = 3x² ≥ 0（仅孤立点为 0）</text>
      <line x1="295" y1="${ry}" x2="515" y2="${ry}" stroke="#64748b" stroke-width="1.1"/>
      <line x1="${rx}" y1="28" x2="${rx}" y2="148" stroke="#64748b" stroke-width="1.1"/>
      <path d="${pts2.join(' ')}" fill="none" stroke="#204E7A" stroke-width="2.4"/>
      <circle cx="${rx}" cy="${ry}" r="4.5" fill="#b8322a"/>
      <text x="${rx}" y="${ry + 16}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#b8322a">f'(0)=0 ≠ 不严格递增！</text>
      <text x="286" y="154" font-size="10" fill="#162838">充要判别：f'≥0 且在任何非退化子区间不恒为 0</text>
    </svg>`;
  }

  function simIntegralMeaning(preset) {
    if (preset === 'xcube_counterexample') {
      return [
        {
          title: '命题检验：“f(x) 严格递增 ⇔ 处处 f\'(x) > 0” 对吗？',
          action: '考察光滑函数 y = x³ 在 (-∞, +∞) 上的单调性与 x = 0 处的导数',
          predictPrompt: '函数 y = x³ 在 x = 0 处导数 f\'(0) = 0，它在 (-∞, +∞) 上还是严格递增的吗？',
          predictOptions: ['是严格递增！所以“严格递增 ⇒ 处处 f\'(x) > 0”是假命题', '不是严格递增，因为 x = 0 处导数为 0'],
          predictAnswer: 0,
          stateSummary: '反例：y = x³ | ∀x₁ < x₂ 有 x₁³ < x₂³（严格递增），但 f\'(0) = 3·0² = 0',
          detail: '考研数一经典概念陷阱：f\'(x) > 0 是严格递增的“充分不必要条件”；真正允许的是导数在孤立点处等于 0（只要不在任何区间上恒为 0）。',
          codeLine: 'x1 < x2 => x1^3 < x2^3, yet f\'(0) = 0!',
          svg: renderXCubeCounterexampleSvg(),
        },
        {
          title: '区分三件事：f 的正负 vs f 的单调性 vs 变上限 F(x) 的单调性',
          action: '对于 F(x) = ∫ₐˣ f(t)dt，F\'(x) = f(x)：决定 F(x) 增减的是 f(x) 的正负号，而非 f(x) 自己增不增！',
          predictPrompt: '若 f(t) > 0 但 f(t) 本身正在递减（如 f(t)=1/t），变上限积分 F(x) = ∫₁ˣ f(t)dt 是增还是减？',
          predictOptions: ['F(x) 严格递增（且上凸，因为 F\'=f>0 而 F\'\'=f\'<0）', 'F(x) 递减'],
          predictAnswer: 0,
          stateSummary: 'F\'(x)=f(x) 管 F 增减 | F\'\'(x)=f\'(x) 管 F 凹凸 | 切勿混淆 f 与 F！',
          detail: '把积分看成“有向面积累加器”就永不混：只要 f(t) 在 x 轴上方（>0），往右走就在继续加正面积，F(x) 就必然增加，只是加得越来越慢（上凸）。',
          codeLine: 'F\'(x) = f(x) > 0 => F strictly increasing; F\'\'(x) = f\'(x) < 0 => F concave',
          svg: renderXCubeCounterexampleSvg(),
        },
        {
          title: '终态总结：严格递增正确判别与可微/连续/可积层级',
          action: '连续 ⇒ 可积 且 必有原函数；有限个第一类间断点 ⇒ 仍可积但原函数不存在（如符号函数 sgn(x)）',
          predictPrompt: '一个函数在闭区间 [a,b] 上可积，它一定存在原函数吗？',
          predictOptions: ['不一定！带跳跃间断点的函数可积，但在跳跃点处不满足达布介值性，无原函数', '一定存在，因为变上限积分 F(x) 处处可导'],
          predictAnswer: 0,
          stateSummary: '层级：处处可导 ⇒ 连续 ⇒ 可积且有原函数；跳跃间断 ⇒ 可积但无原函数',
          detail: '牢记变上限积分定理条件：f 在 x₀ 处“连续”才能推出 F\'(x₀) = f(x₀)；在跳跃间断点处，F(x) 虽连续但不可导！',
          codeLine: 'continuous => integrable & has antiderivative; jump discontinuity => integrable, NO antiderivative',
          svg: renderXCubeCounterexampleSvg(),
        },
      ];
    }

    // Default: 3-step guided progression of "积分不是一个结果吗？" + interactive slider panel!
    const s1 = computeIntegralState(3.0, 0.2);
    const s2 = computeIntegralState(2.2, 0.2);
    const s3 = computeIntegralState(1.0, 0.2);
    return [
      {
        title: '身份 ①：定积分 ∫₀³ (t−1)dt 是一个“固定的数”（1.5）',
        action: '上下限 0 和 3 都锁死 → 负三角形面积 (-0.5) + 正三角形面积 (+2.0) = 净有向面积 1.5',
        predictPrompt: '把积分变量 t 全部改写成 u，即 ∫₀³ (u−1)du，结果会变吗？',
        predictOptions: ['不变，仍是常数 1.5（t 只是哑变量/求和指标，算完即消失）', '会变成关于 u 的函数'],
        predictAnswer: 0,
        stateSummary: '固定定积分 ∫₀³ (t−1)dt = -0.5 + 2.0 = 1.5（常数，与哑变量字母无关）',
        detail: '当你说“积分是一个结果”时，说的正是上下限固定的定积分：输入整个区间 [0,3]，输出唯一一个实数 1.5。',
        codeLine: '∫[0..3] (t - 1) dt = -0.5 + 2.0 = 1.5 (a NUMBER)',
        svg: renderIntegralInteractiveSvg(s1, false),
      },
      {
        title: '身份 ②：变上限积分 F(x) = ∫₀ˣ (t−1)dt 是一个“随 x 变化的函数”',
        action: '松开上限让 x 滑动：每给一个 x，就算出 [0, x] 上的净面积 F(x) = ½x² − x；右移极小步 h 时增量 ΔF ≈ f(x)·h',
        predictPrompt: '当上限 x 从 0 滑到 1 时，f(t) = t − 1 < 0，此时 F(x) 怎么变化？在 x = 1 处 F(x) 取到什么？',
        predictOptions: ['F(x) 持续减小，在 x = 1 处取极小值 F(1) = -0.5（此后 f > 0 开始回升）', 'F(x) 一直增加'],
        predictAnswer: 0,
        stateSummary: '变上限 F(x) = ½x² − x | 窄条 ΔF = F(x+h)−F(x) ≈ f(x)·h ⇒ F\'(x) = f(x)',
        detail: '把积分看成动态“面积累加器”：x 每往右挪一小步 h，新吃进来的细窄矩形高约 f(x)、宽为 h，所以变化率 ΔF/h → f(x)！这就是微积分基本定理的直观本质。',
        codeLine: 'F(x) = ∫[0..x] (t-1)dt = 0.5x² - x;  (F(x+h)-F(x))/h -> f(x)',
        svg: renderIntegralInteractiveSvg(s2, false),
      },
      {
        title: '身份 ③：不定积分 ∫(x−1)dx = ½x² − x + C 是一整族上下平移曲线',
        action: '所有导数等于 x−1 的原函数都只差一个常数 C（改变下限 a 等价于改变常数 C）',
        predictPrompt: '为什么定积分计算可以省掉 +C，而不定积分漏写 +C 一定扣分？',
        predictOptions: ['不定积分代表全体原函数曲线族；牛顿-莱布尼茨 F(b)+C − (F(a)+C) 里 C 恰好抵消', '因为不定积分默认 C = 0'],
        predictAnswer: 0,
        stateSummary: '不定积分 = 全体原函数族 ½x² − x + C | x=1 处所有族曲线切线均水平（斜率 f(1)=0）',
        detail: '一张图彻底分清三兄弟：定积分 = 1 个数；变上限积分 = 锚定 F(a)=0 的 1 条具体曲线；不定积分 = 上下平移的无数条曲线族 (+C)！',
        codeLine: '∫(x - 1)dx = 0.5x² - x + C  (Family of curves)',
        svg: renderIntegralInteractiveSvg(s3, true),
      },
    ];
  }

  /* ============================================================================
   * 1c. Math Visual Lab: m06_mvt_secant
   *     (1) MVT Secant vs Tangent & 4 Step-Size Regimes (1, sin x, sqrt(x), x)
   *     (2) Horizontal-Line Root Slider for y = x*e^(-x) - a
   * ========================================================================== */
  function computeMvtState(stepType, fnType, xRaw) {
    const sType = ['const1', 'sinx', 'sqrtx', 'linx'].includes(stepType) ? stepType : 'const1';
    const fType = fnType === 'ln' ? 'ln' : 'sqrt';
    const x = Math.max(1.5, Math.min(20, Math.round((Number(xRaw) || 4) * 2) / 2));
    const deltaFn = t => (sType === 'const1' ? 1 : sType === 'sinx' ? Math.sin(t) : sType === 'sqrtx' ? Math.sqrt(t) : t);
    const f = t => (fType === 'ln' ? Math.log(t) : Math.sqrt(t));
    const df = t => (fType === 'ln' ? 1 / t : 0.5 / Math.sqrt(t));
    const delta = deltaFn(x);
    const x2 = x + delta;
    const fx = f(x);
    const fx2 = f(x2);
    const diff = fx2 - fx;
    const nearZero = Math.abs(delta) < 1e-5;
    const secSlope = nearZero ? df(x) : diff / delta;
    const leftSlope = df(x);
    let xi = x;
    if (!nearZero) {
      if (fType === 'sqrt') {
        const avg = (Math.sqrt(x) + Math.sqrt(x2)) / 2;
        xi = avg * avg;
      } else {
        xi = delta / Math.log(x2 / x);
      }
    }
    const stepLabels = {
      const1: 'Δ(x) = 1（固定常数步长）',
      sinx: 'Δ(x) = sin x（有界变号步长）',
      sqrtx: 'Δ(x) = √x（无界慢增步长）',
      linx: 'Δ(x) = x（线性无界步长）',
    };
    let limitText = '必趋于 0';
    let limitOk = true;
    if (sType === 'const1') {
      limitText = '必趋于 0（|Δ|=1 有界，ξₓ > x → +∞）';
    } else if (sType === 'sinx') {
      limitText = '必趋于 0（|sin x| ≤ 1 有界，ξₓ ≥ x−1 → +∞）';
    } else if (sType === 'sqrtx') {
      if (fType === 'sqrt') {
        limitText = '反例命中！极限 → 0.50 ≠ 0（∞·0 抵消）';
        limitOk = false;
      } else {
        limitText = 'ln(x+√x)−ln x → 0（说明需按导数衰减阶匹配反例 f=√x！）';
        limitOk = false;
      }
    } else {
      if (fType === 'ln') {
        limitText = '反例命中！恒等于 ln 2 ≈ 0.693 ≠ 0';
        limitOk = false;
      } else {
        limitText = '反例命中！(√2−1)√x → +∞ ≠ 0';
        limitOk = false;
      }
    }
    return {
      stepType: sType,
      fnType: fType,
      stepLabel: stepLabels[sType],
      fnLabel: fType === 'ln' ? 'f(x) = ln x（f\'(x)=1/x→0）' : 'f(x) = √x（f\'(x)=1/(2√x)→0）',
      x, delta, x2, fx, fx2, diff, xi, secSlope, leftSlope,
      limitText, limitOk, f, df, deltaFn,
    };
  }

  function renderMvtSecantSvg(st) {
    const W = 540, H = 196;
    // Left panel: local MVT view around [min(x,x2), max(x,x2)]
    const lo = Math.min(st.x, st.x2);
    const hi = Math.max(st.x, st.x2);
    const span = Math.max(0.8, hi - lo);
    const padX = span * 0.24;
    const xMin = Math.max(0.2, lo - padX);
    const xMax = hi + padX;
    const yVals = [];
    for (let k = 0; k <= 40; k++) {
      const t = xMin + (xMax - xMin) * (k / 40);
      yVals.push(st.f(t));
    }
    const yLo = Math.min(...yVals), yHi = Math.max(...yVals);
    const yPad = Math.max(0.12, (yHi - yLo) * 0.25);
    const yMin = yLo - yPad, yMax = yHi + yPad;
    const lx0 = 34, ly0 = 32, lw = 222, lh = 128;
    const px = t => lx0 + ((t - xMin) / (xMax - xMin)) * lw;
    const py = y => ly0 + lh - ((y - yMin) / (yMax - yMin)) * lh;

    let body = `<rect x="4" y="4" width="262" height="188" rx="8" fill="#fbfcfd" stroke="#d9e4ec"/>`;
    body += `<text x="14" y="21" font-size="11" font-weight="700" fill="#135D56">① 局部割线 vs 切线（ξₓ ∈ (${lo.toFixed(1)}, ${hi.toFixed(1)})）</text>`;
    body += `<line x1="${lx0}" y1="${ly0 + lh}" x2="${lx0 + lw + 4}" y2="${ly0 + lh}" stroke="#94a3b8" stroke-width="1"/>`;
    body += `<line x1="${lx0}" y1="${ly0}" x2="${lx0}" y2="${ly0 + lh}" stroke="#94a3b8" stroke-width="1"/>`;

    const cPts = [];
    for (let k = 0; k <= 40; k++) {
      const t = xMin + (xMax - xMin) * (k / 40);
      cPts.push(`${k === 0 ? 'M' : 'L'} ${px(t).toFixed(1)} ${py(st.f(t)).toFixed(1)}`);
    }
    body += `<path d="${cPts.join(' ')}" fill="none" stroke="#135D56" stroke-width="2.2"/>`;
    // Left-endpoint tangent at x (dashed grey — shows secant != f'(x)!)
    const lt1 = Math.max(xMin, st.x - span * 0.35), lt2 = Math.min(xMax, st.x + span * 0.65);
    const ly1 = st.fx + st.leftSlope * (lt1 - st.x), ly2 = st.fx + st.leftSlope * (lt2 - st.x);
    body += `<line x1="${px(lt1).toFixed(1)}" y1="${py(ly1).toFixed(1)}" x2="${px(lt2).toFixed(1)}" y2="${py(ly2).toFixed(1)}" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="4 3"/>`;
    // Secant chord (blue)
    body += `<line x1="${px(st.x).toFixed(1)}" y1="${py(st.fx).toFixed(1)}" x2="${px(st.x2).toFixed(1)}" y2="${py(st.fx2).toFixed(1)}" stroke="#204E7A" stroke-width="2"/>`;
    // Parallel MVT tangent at xi (terracotta)
    const mt1 = Math.max(xMin, st.xi - span * 0.42), mt2 = Math.min(xMax, st.xi + span * 0.42);
    const fxi = st.f(st.xi);
    const my1 = fxi + st.secSlope * (mt1 - st.xi), my2 = fxi + st.secSlope * (mt2 - st.xi);
    body += `<line x1="${px(mt1).toFixed(1)}" y1="${py(my1).toFixed(1)}" x2="${px(mt2).toFixed(1)}" y2="${py(my2).toFixed(1)}" stroke="#9B4A2A" stroke-width="2"/>`;
    body += `<circle cx="${px(st.x).toFixed(1)}" cy="${py(st.fx).toFixed(1)}" r="3.6" fill="#204E7A"/>`;
    body += `<circle cx="${px(st.x2).toFixed(1)}" cy="${py(st.fx2).toFixed(1)}" r="3.6" fill="#204E7A"/>`;
    body += `<circle cx="${px(st.xi).toFixed(1)}" cy="${py(fxi).toFixed(1)}" r="4.3" fill="#b8322a"/>`;
    body += `<text x="${px(st.xi).toFixed(1)}" y="${Math.max(ly0 + 12, py(fxi) - 8).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#b8322a">ξₓ=${st.xi.toFixed(2)}</text>`;
    body += `<text x="14" y="182" font-size="9.8" font-weight="700" fill="#204E7A">蓝=割线  红=f'(ξₓ)平行切线  灰虚=左端f'(x)</text>`;

    // Right panel: global D(t) = f(t+Δ(t)) - f(t) over t in [1.5, 20]
    const rx0 = 304, ry0 = 32, rw = 218, rh = 128;
    const dPtsData = [];
    for (let k = 0; k <= 74; k++) {
      const t = 1.5 + (18.5 * k) / 74;
      const dVal = st.f(t + st.deltaFn(t)) - st.f(t);
      dPtsData.push([t, dVal]);
    }
    const dMinRaw = Math.min(0, ...dPtsData.map(p => p[1]));
    const dMaxRaw = Math.max(0.8, ...dPtsData.map(p => p[1]));
    const dSpan = Math.max(0.6, dMaxRaw - dMinRaw);
    const dLo = dMinRaw - dSpan * 0.12, dHi = dMaxRaw + dSpan * 0.12;
    const rpx = t => rx0 + ((t - 1.5) / 18.5) * rw;
    const rpy = v => ry0 + rh - ((v - dLo) / (dHi - dLo)) * rh;

    body += `<rect x="274" y="4" width="262" height="188" rx="8" fill="#fbfcfd" stroke="#d9e4ec"/>`;
    body += `<text x="284" y="21" font-size="11" font-weight="700" fill="#204E7A">② 差值轨迹 D(t) = f(t+Δ) − f(t)（t∈[1.5,20]）</text>`;
    // Zero axis
    const zY = rpy(0);
    body += `<line x1="${rx0}" y1="${zY.toFixed(1)}" x2="${rx0 + rw + 4}" y2="${zY.toFixed(1)}" stroke="#64748b" stroke-width="1.2"/>`;
    body += `<line x1="${rx0}" y1="${ry0}" x2="${rx0}" y2="${ry0 + rh}" stroke="#94a3b8" stroke-width="1"/>`;
    // Non-zero asymptote dashed line if applicable
    if (st.stepType === 'sqrtx' && st.fnType === 'sqrt') {
      const ay = rpy(0.5);
      body += `<line x1="${rx0}" y1="${ay.toFixed(1)}" x2="${rx0 + rw}" y2="${ay.toFixed(1)}" stroke="#b8322a" stroke-width="1.2" stroke-dasharray="4 3"/>`;
      body += `<text x="${rx0 + rw - 2}" y="${(ay - 4).toFixed(1)}" text-anchor="end" font-size="9.5" font-weight="700" fill="#b8322a">极限 0.5 ≠ 0</text>`;
    } else if (st.stepType === 'linx' && st.fnType === 'ln') {
      const ay = rpy(Math.LN2);
      body += `<line x1="${rx0}" y1="${ay.toFixed(1)}" x2="${rx0 + rw}" y2="${ay.toFixed(1)}" stroke="#b8322a" stroke-width="1.2" stroke-dasharray="4 3"/>`;
      body += `<text x="${rx0 + rw - 2}" y="${(ay - 4).toFixed(1)}" text-anchor="end" font-size="9.5" font-weight="700" fill="#b8322a">恒为 ln2≈0.693</text>`;
    }
    const gPath = dPtsData.map((p, i) => `${i === 0 ? 'M' : 'L'} ${rpx(p[0]).toFixed(1)} ${rpy(p[1]).toFixed(1)}`).join(' ');
    body += `<path d="${gPath}" fill="none" stroke="${st.limitOk ? '#135D56' : '#9B4A2A'}" stroke-width="2.1"/>`;
    body += `<circle cx="${rpx(st.x).toFixed(1)}" cy="${rpy(st.diff).toFixed(1)}" r="4.5" fill="#b8322a"/>`;
    body += `<text x="284" y="182" font-size="10" font-weight="700" fill="${st.limitOk ? '#135D56' : '#b8322a'}">当前 D(${st.x.toFixed(1)}) = ${st.diff.toFixed(4)} | ${st.limitOk ? '→ 0' : '不保证趋 0'}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="拉格朗日中值定理割线切线与步长判别图">${body}</svg>`;
  }

  function computeRootSliderState(aRaw) {
    const E_INV = Math.exp(-1);
    const aNum = Number(aRaw);
    const a = Number.isFinite(aNum) ? Math.max(-0.25, Math.min(0.55, Math.round(aNum * 10000) / 10000)) : 0.2;
    const h = x => x * Math.exp(-x);
    const bisect = (lo, hi) => {
      let l = lo, r = hi;
      const fl = h(l) - a;
      for (let k = 0; k < 48; k++) {
        const m = 0.5 * (l + r);
        const fm = h(m) - a;
        if ((fl <= 0 && fm <= 0) || (fl >= 0 && fm >= 0)) l = m;
        else r = m;
      }
      return 0.5 * (l + r);
    };
    let roots = [];
    let regime = '';
    let contNote = '';
    let isTangent = false;
    if (Math.abs(a - E_INV) < 0.0005) {
      roots = [1.0];
      isTangent = true;
      regime = 'a = e⁻¹（临界相切：1 个重根 x = 1）';
      contNote = '注意！相切时 h(1)−a = 0 仍有 1 个零点，1/(xe⁻ˣ−a) 在 x=1 处不连续！';
    } else if (a > E_INV) {
      roots = [];
      regime = 'a > e⁻¹（水平线高于峰值：0 个实根）';
      contNote = '分母 xe⁻ˣ − a < 0 恒不为 0 ⇒ 1/(xe⁻ˣ − a) 在 (−∞, +∞) 处处连续！';
    } else if (a <= 0) {
      const r0 = a === 0 ? 0.0 : bisect(-1.2, 0.0);
      roots = [r0];
      regime = a === 0 ? 'a = 0（穿过原点：仅 1 个实根 x = 0）' : 'a < 0（右端渐近 0 > a：仅 1 个负实根）';
      contNote = `注意右端 lim(xe⁻ˣ − a) = −a = ${(-a).toFixed(2)} ≥ 0（绝非 1−a），(0,+∞) 上无零点`;
    } else {
      const r1 = bisect(0.0, 1.0);
      const r2 = bisect(1.0, 18.0);
      roots = [r1, r2];
      regime = '0 < a < e⁻¹（水平线两截曲线：2 个实根）';
      contNote = `在 (0,1) 与 (1,+∞) 各有 1 个实根；右端极限为 −a = ${(-a).toFixed(2)} < 0`;
    }
    return {
      a,
      eInv: E_INV,
      roots,
      rootCount: roots.length,
      isTangent,
      regime,
      contNote,
      rightLimit: -a,
    };
  }

  function renderXeMinusXSvg(rst) {
    const W = 540, H = 196;
    const ox = 42, oy = 24, gw = 472, gh = 142;
    const xMin = -0.7, xMax = 6.2, yMin = -0.35, yMax = 0.56;
    const px = x => ox + ((x - xMin) / (xMax - xMin)) * gw;
    const py = y => oy + gh - ((y - yMin) / (yMax - yMin)) * gh;

    let body = `<rect x="4" y="4" width="532" height="188" rx="8" fill="#fbfcfd" stroke="#d9e4ec"/>`;
    // Axes
    body += `<line x1="${ox}" y1="${py(0).toFixed(1)}" x2="${ox + gw}" y2="${py(0).toFixed(1)}" stroke="#64748b" stroke-width="1.2"/>`;
    body += `<line x1="${px(0).toFixed(1)}" y1="${oy}" x2="${px(0).toFixed(1)}" y2="${oy + gh}" stroke="#64748b" stroke-width="1.2"/>`;
    // e^-1 peak horizontal guide
    const peakY = py(rst.eInv);
    body += `<line x1="${ox}" y1="${peakY.toFixed(1)}" x2="${ox + gw}" y2="${peakY.toFixed(1)}" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="3 3"/>`;
    body += `<text x="${px(1).toFixed(1)}" y="${(peakY - 6).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#135D56">极大值点 (1, e⁻¹ ≈ 0.368)</text>`;
    // Curve h(x) = x e^-x
    const pts = [];
    for (let k = 0; k <= 120; k++) {
      const x = xMin + (xMax - xMin) * (k / 120);
      const y = x * Math.exp(-x);
      if (y >= yMin - 0.1) pts.push(`${pts.length === 0 ? 'M' : 'L'} ${px(x).toFixed(1)} ${py(Math.max(yMin, y)).toFixed(1)}`);
    }
    body += `<path d="${pts.join(' ')}" fill="none" stroke="#135D56" stroke-width="2.5"/>`;
    body += `<circle cx="${px(1).toFixed(1)}" cy="${peakY.toFixed(1)}" r="3.6" fill="#135D56"/>`;
    // Movable horizontal line y = a
    const ay = py(rst.a);
    const lineCol = rst.rootCount === 0 ? '#204E7A' : (rst.isTangent ? '#b45309' : '#b8322a');
    body += `<line x1="${ox}" y1="${ay.toFixed(1)}" x2="${ox + gw}" y2="${ay.toFixed(1)}" stroke="${lineCol}" stroke-width="2" stroke-dasharray="6 3"/>`;
    body += `<text x="${ox + gw - 4}" y="${Math.max(oy + 12, ay - 5).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="${lineCol}">水平线 y = a = ${rst.a.toFixed(rst.isTangent ? 4 : 2)}</text>`;
    // Intersections
    rst.roots.forEach((rx, idx) => {
      if (rx >= xMin && rx <= xMax) {
        body += `<line x1="${px(rx).toFixed(1)}" y1="${ay.toFixed(1)}" x2="${px(rx).toFixed(1)}" y2="${py(0).toFixed(1)}" stroke="#b8322a" stroke-width="1.2" stroke-dasharray="2 2"/>`;
        body += `<circle cx="${px(rx).toFixed(1)}" cy="${ay.toFixed(1)}" r="4.8" fill="#b8322a" stroke="#fff" stroke-width="1.2"/>`;
        body += `<text x="${px(rx).toFixed(1)}" y="${(py(0) + 14).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#b8322a">x${idx + 1}≈${rx.toFixed(2)}</text>`;
      }
    });
    // Asymptote note
    body += `<text x="${ox + gw - 4}" y="${(py(0) + 14).toFixed(1)}" text-anchor="end" font-size="9.8" fill="#475569">x→+∞: xe⁻ˣ → 0⁺（y=xe⁻ˣ−a → −a）</text>`;
    body += `<text x="16" y="184" font-size="10.8" font-weight="700" fill="${lineCol}">${esc(rst.regime)}  |  实根数 = ${rst.rootCount}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="lab-svg" role="img" aria-label="y=xe^-x-a水平线截根图">${body}</svg>`;
  }

  function simMvtSecant(preset) {
    if (preset === 'root_slider') {
      const r0 = computeRootSliderState(-0.10);
      const r1 = computeRootSliderState(0.20);
      const r2 = computeRootSliderState(Math.exp(-1));
      const r3 = computeRootSliderState(0.45);
      return [
        {
          title: '第 1 步：画准核心曲线 h(x) = x e⁻ˣ 的单调性与两端极限',
          action: '求导 h\'(x) = (1 − x)e⁻ˣ：在 (−∞,1) 严增、在 (1,+∞) 严减，唯一极大值 h(1) = e⁻¹',
          predictPrompt: '当 x → +∞ 时，h(x) − a = x e⁻ˣ − a 的极限是多少？（高频易错！）',
          predictOptions: ['−a（因为 x e⁻ˣ → 0⁺）', '1 − a'],
          predictAnswer: 0,
          stateSummary: 'h(−∞)=−∞ ↑ h(1)=e⁻¹ ↓ h(+∞)=0⁺ | 方程 xe⁻ˣ−a=0 等价于水平线 y=a 截曲线 y=xe⁻ˣ',
          detail: '牢记指数碾压多项式：lim_{x→+∞} x/eˣ = 0，因此 h(x)−a 右端极限必为 0 − a = −a！',
          codeLine: 'h\'(x) = (1-x)e^{-x}; lim_{x->+inf} (x e^{-x} - a) = -a',
          svg: renderXeMinusXSvg(r0),
        },
        {
          title: '第 2 步：0 < a < e⁻¹ 时，水平线 y = a 与曲线有 2 个交点',
          action: '左右两支单调区间各跨过 y = a 一次：在 (0,1) 与 (1,+∞) 各恰有 1 根',
          predictPrompt: '若 a ≤ 0，方程 x e⁻ˣ = a 在 (−∞,+∞) 内有几个实根？',
          predictOptions: ['恰有 1 个实根（位于 (−∞, 0] 内；(0,+∞) 上 xe⁻ˣ > 0 ≥ a 无根）', '有 2 个实根'],
          predictAnswer: 0,
          stateSummary: 'a ≤ 0 ⇒ 1 根 | 0 < a < e⁻¹ ⇒ 2 根（用上方滑块亲自拖过 0 验证！）',
          detail: '参数分离的核心威力：把“求含参方程零点”转化为“固定函数图像 + 水平线 y=a 上下扫描”。',
          codeLine: '0 < a < 1/e => roots in (0,1) and (1,+inf)',
          svg: renderXeMinusXSvg(r1),
        },
        {
          title: '第 3 步：相切临界点 a = e⁻¹ 必须单独核验！',
          action: '当 a = e⁻¹ 时，水平线恰好与曲线在顶点 (1, e⁻¹) 相切，此时 h(1) − a = 0',
          predictPrompt: '若题目要求函数 1/(x e⁻ˣ − a) 在 (−∞,+∞) 上处处连续，临界值 a = e⁻¹ 能否取等号？',
          predictOptions: ['绝对不能！a = e⁻¹ 时分母在 x=1 处等于 0，存在间断点', '可以取等号'],
          predictAnswer: 0,
          stateSummary: 'a = e⁻¹ ⇒ 1 个相切重根 x = 1 ⇒ 分母有零点（不满足处处连续）',
          detail: '闭区间/临界取等是考研最爱埋的细节：相切 ≠ 无根！必须严格大于极大值 e⁻¹ 才能彻底脱开曲线。',
          codeLine: 'a == e^{-1} => h(1) - a = 0 (tangent double root, NOT continuous!)',
          svg: renderXeMinusXSvg(r2),
        },
        {
          title: '第 4 步：a > e⁻¹ 时，水平线完全悬空 → 0 个实根',
          action: '对一切 x ∈ ℝ 均有 x e⁻ˣ ≤ e⁻¹ < a，故分母 x e⁻ˣ − a < 0 恒不为 0',
          predictPrompt: '综上，使 1/(x e⁻ˣ − a) 在 ℝ 上处处连续的充要条件是？',
          predictOptions: ['a > e⁻¹（严格大于极大值）', 'a ≥ e⁻¹ 或 a < 0'],
          predictAnswer: 0,
          stateSummary: '终态汇总：a≤0 (1根) | 0<a<e⁻¹ (2根) | a=e⁻¹ (1重根) | a>e⁻¹ (0根 · 处处连续)',
          detail: '同理可迁移到 1/(ln x / x − a) 在 (0,+∞) 处处连续：极大值在 x=e 处取 e⁻¹，同样要求 a > e⁻¹！',
          codeLine: 'continuous on R <=> a > e^{-1}',
          svg: renderXeMinusXSvg(r3),
        },
      ];
    }

    // Default preset: mvt_steps
    const s1 = computeMvtState('const1', 'sqrt', 4.0);
    const s2 = computeMvtState('sinx', 'sqrt', 4.0);
    const s3 = computeMvtState('sqrtx', 'sqrt', 9.0);
    const s4 = computeMvtState('linx', 'ln', 4.0);
    return [
      {
        title: '核心破冰：有限步长差商 [f(x+1)−f(x)]/1 是割线斜率，不是 f\'(x)！',
        action: '导数定义要求步长 Δx → 0；当步长恒为 1 时，需用拉格朗日中值定理化为 f\'(ξₓ)，其中 ξₓ ∈ (x, x+1)',
        predictPrompt: '已知 lim_{x→+∞} f\'(x) = 0，为什么 lim_{x→+∞} [f(x+1) − f(x)] = 0？',
        predictOptions: ['由拉格朗日得 f(x+1)−f(x) = f\'(ξₓ)·1，且 ξₓ > x → +∞，故趋于 0', '因为直接把 [f(x+1)−f(x)]/1 当作导数定义 f\'(x)'],
        predictAnswer: 0,
        stateSummary: 'Δ = 1 固定有界 ⇒ f(x+1)−f(x) = f\'(ξₓ) → 0（切记：等于中间点 ξₓ 切线，而非左端 f\'(x)）',
        detail: '观察上方左图：蓝线（割线）与灰虚线（左端切线 f\'(x)）明显不平行，真正与割线平行的是红点 ξₓ 处的切线 f\'(ξₓ)！',
        codeLine: 'f(x+1) - f(x) = f\'(xi_x) * 1,  xi_x in (x, x+1) -> +inf',
        svg: renderMvtSecantSvg(s1),
      },
      {
        title: '进阶步长 Δ = sin x：有界但会变号甚至等于 0',
        action: '分三类：sin x = 0 时差直接为 0；sin x ≠ 0 时统一估计 |f(x+sin x)−f(x)| = |f\'(ξₓ)|·|sin x| ≤ |f\'(ξₓ)|',
        predictPrompt: '当 sin x < 0 时，中值点 ξₓ 落在哪个区间？ξₓ 还会趋向 +∞ 吗？',
        predictOptions: ['ξₓ ∈ (x+sin x, x)，满足 ξₓ ≥ x − 1 → +∞，故极限仍必为 0', '因为 sin x 变号，无法应用拉格朗日中值定理'],
        predictAnswer: 0,
        stateSummary: '|Δ(x)| = |sin x| ≤ 1 有界 ⇒ |差值| ≤ |f\'(ξₓ)| → 0（务必分 sin x = 0 / > 0 / < 0！）',
        detail: '有界步长的本质：只要 |Δ(x)| ≤ M（常数），就满足 ξₓ ≥ x − M → +∞ 且 |Δ|·|f\'(ξₓ)| ≤ M|f\'(ξₓ)| → 0。',
        codeLine: '|f(x+sin x) - f(x)| <= |f\'(xi_x)| -> 0  (xi_x >= x - 1)',
        svg: renderMvtSecantSvg(s2),
      },
      {
        title: '无界步长 Δ = √x：出现 ∞ · 0 拔河，极限不再保证为 0！',
        action: '构造反例思路：要让 √x · f\'(ξₓ) 不趋于 0，令 f\'(t) ~ t^(−1/2) 积分即得 f(x) = √x！',
        predictPrompt: '取 f(x) = √x（满足 f\'(x) = 1/(2√x) → 0），lim_{x→+∞} [√(x+√x) − √x] 等于多少？',
        predictOptions: ['1/2（≠ 0，分子有理化 √x / (√(x+√x) + √x) → 1/2）', '0'],
        predictAnswer: 0,
        stateSummary: '反例 f(x)=√x：步长 Δ=√x 与 f\'(ξₓ)~1/(2√x) 恰好抵消，差值稳定趋近 0.5！',
        detail: '反例绝非死背：步长是 Δ(x)，就把 f\'(t) 设计成 1/Δ(t) 同阶再积分，立刻自动长出反例！',
        codeLine: 'sqrt(x + sqrt(x)) - sqrt(x) = sqrt(x) / (sqrt(x+sqrt(x)) + sqrt(x)) -> 1/2',
        svg: renderMvtSecantSvg(s3),
      },
      {
        title: '线性无界步长 Δ = x：f(2x) − f(x) 的两个经典反例',
        action: '按同阶匹配：Δ(x)=x ⇒ 取 f\'(t)=1/t 得 f(x)=ln x（差恒为 ln 2）；取更慢 f(x)=√x（差趋 +∞）',
        predictPrompt: '对于 f(x) = ln x（x ≥ 1），f\'(x) = 1/x → 0，而 f(2x) − f(x) 等于多少？',
        predictOptions: ['恒等于常数 ln 2 ≈ 0.6931 ≠ 0', '趋于 0'],
        predictAnswer: 0,
        stateSummary: '总判断律：|Δ(x)| 有界 ⇒ 必趋 0；Δ(x) 无界 ⇒ 形成 ∞·0 型，按 f\'~1/Δ 即可构造反例！',
        detail: '在上方交互台亲自切换 Δ=1 / sin x / √x / x 与 f=√x / ln x，右图轨迹 D(t) 一目了然！',
        codeLine: 'ln(2x) - ln(x) = ln 2 != 0  |  sqrt(2x) - sqrt(x) = (sqrt(2)-1)sqrt(x) -> +inf',
        svg: renderMvtSecantSvg(s4),
      },
    ];
  }

  /* ============================================================================
   * 2. Catalog Registry (1 Math Visual Lab + 8 Stable 408 Mechanism labIds)
   * ========================================================================== */
  const LABS = [
    {
      id: 'm08_integral_meaning',
      tag: '数学一 · 直观',
      title: '积分不是一个结果吗？（定积分 / 变上限 / 不定积分）',
      subtitle: '拖动上限 x 实时看正负面积、窄条 ΔF≈f(x)h、+C 族与 y=x³ 反例',
      interactiveIntegral: true,
      presets: [
        { key: 'three_roles', label: '积分三重身份 + 拖动上限 x' },
        { key: 'xcube_counterexample', label: '反例：y = x³ 在 x=0 严格递增' },
      ],
      build: simIntegralMeaning,
    },
    {
      id: 'm06_mvt_secant',
      tag: '数学一 · 直观',
      title: '中值定理割线切线、步长判别与 xe⁻ˣ−a 截根',
      subtitle: '实时对比割线与切线、Δ=1/sin x/√x/x 轨迹与水平线 y=a 截根滑块',
      interactiveMvt: true,
      presets: [
        { key: 'mvt_steps', label: '割线 vs 切线 + 四类步长实时模拟' },
        { key: 'root_slider', label: 'y = xe⁻ˣ − a 水平线截根滑块' },
      ],
      build: simMvtSecant,
    },
    {
      id: 'ds05_cll',
      tag: '数据结构',
      title: '无头结点循环链表删首结点',
      subtitle: '指针重连顺序 + 单结点自指边界',
      presets: [
        { key: 'three', label: '3 结点环 (X→Y→Z→X)' },
        { key: 'single', label: '单结点边界 (X→X)' },
      ],
      build: simCircularList,
    },
    {
      id: 'ds05_stack_queue',
      aliases: ['ds06_circular_queue'],
      tag: '数据结构',
      title: '循环队列 3 约定、链队列删尾与栈序列',
      subtitle: '牺牲1格 / size / tag 环形实时模拟 + 带头/无头链队列删末结点 + 栈序列',
      interactiveQueue: true,
      presets: [
        { key: 'queue_circ', label: '循环队列 3 约定（实时模拟）' },
        { key: 'linked_queue_del', label: '链队列删最后结点（带头 vs 无头）' },
        { key: 'stack_iioioo', label: '栈序列 IIOIOO' },
        { key: 'stack_oi', label: '下溢边界 OI' },
      ],
      build: simStackQueue,
    },
    {
      id: 'ds09_kmp',
      tag: '数据结构',
      title: 'KMP next 与 nextval 匹配步进',
      subtitle: '1-based 主串不回溯 + nextval 省冗余比较',
      presets: [
        { key: 'next', label: '标准 next 表' },
        { key: 'nextval', label: '优化 nextval 表' },
      ],
      build: simKmp,
    },
    {
      id: 'ds10_tree_heap',
      tag: '数据结构',
      title: 'AVL 平衡旋转与自底向上建堆',
      subtitle: 'LR 双旋恢复平衡 + O(n) 大根堆下坠',
      presets: [
        { key: 'avl_lr', label: 'AVL LR 双旋' },
        { key: 'heap', label: '大根堆自底向上构建' },
      ],
      build: simTreeHeap,
    },
    {
      id: 'co10_cache_tlb',
      tag: '计组 / OS',
      title: '2 路组相联 Cache 与 TLB/页表转换',
      subtitle: 'Tag/Set/Offset 拆分 LRU + 虚实转换与缺页',
      presets: [
        { key: 'cache', label: '2 路组相联 Cache + LRU' },
        { key: 'tlb', label: 'TLB + 页表 + 缺页异常' },
      ],
      build: simCacheTlb,
    },
    {
      id: 'co20_pipeline',
      tag: '计算机组成',
      title: '5 级流水线时空图与数据冒险',
      subtitle: 'Load-Use 1 拍气泡 vs 无转发 2 拍停顿',
      presets: [
        { key: 'forward', label: '开启旁路转发 (8 拍)' },
        { key: 'no_forward', label: '关闭旁路转发 (10 拍)' },
      ],
      build: simPipeline,
    },
    {
      id: 'os04_sched_pv_banker',
      tag: '操作系统',
      title: '银行家安全检查与信号量 PV 顺序',
      subtitle: '安全性序列逐轮回收 + 同步 P 先于互斥 P',
      presets: [
        { key: 'banker', label: '银行家安全序列检查' },
        { key: 'pv', label: '生产者-消费者 PV 顺序' },
      ],
      build: simOsSyncBanker,
    },
    {
      id: 'cn06_gbn_tcp_cwnd',
      tag: '计算机网络',
      title: 'TCP 拥塞控制 cwnd 与 GBN/SR 窗口',
      subtitle: '慢开始/拥塞避免/3冗余ACK快恢复/超时 + 丢帧重传',
      presets: [
        { key: 'tcp', label: 'TCP Reno cwnd 演进' },
        { key: 'gbn_sr', label: 'GBN vs SR 丢帧对比' },
      ],
      build: simNetWindowTcp,
    },
  ];

  const LAB_BY_ID = Object.fromEntries(LABS.map(l => [l.id, l]));
  const LAB_ALIASES = {
    ds06_circular_queue: { labId: 'ds05_stack_queue', presetKey: 'queue_circ' },
  };
  Object.keys(LAB_ALIASES).forEach(alias => {
    const target = LAB_BY_ID[LAB_ALIASES[alias].labId];
    if (target) LAB_BY_ID[alias] = target;
  });

  function resolveLab(labId, presetKey) {
    const ali = LAB_ALIASES[labId];
    const resolvedId = ali ? ali.labId : labId;
    const lab = LAB_BY_ID[resolvedId] || null;
    if (!lab) return null;
    const p = presetKey || (ali ? ali.presetKey : undefined);
    const validPreset = p && lab.presets.some(pr => pr.key === p) ? p : lab.presets[0].key;
    return { lab, presetKey: validPreset };
  }

  function buildSteps(labId, presetKey) {
    const res = resolveLab(labId, presetKey) || { lab: LABS[0], presetKey: LABS[0].presets[0].key };
    return { lab: res.lab, presetKey: res.presetKey, steps: res.lab.build(res.presetKey) };
  }

  function verifyAll() {
    const report = [];
    // Verify Math integral numerical invariants
    const i0 = computeIntegralState(0, 0.2);
    const i1 = computeIntegralState(1, 0.2);
    const i2 = computeIntegralState(2, 0.2);
    const i3 = computeIntegralState(3, 0.2);
    if (i0.Fx !== 0 || i1.Fx !== -0.5 || i2.Fx !== 0 || i3.Fx !== 1.5 || i1.fx !== 0 || i3.fx !== 2) {
      throw new Error('Integral math invariants failed');
    }
    // Verify 3-Convention Circular Queue invariants
    let q1 = cqCreateState('sacrifice1');
    for (let k = 0; k < 5; k++) q1 = cqApplyOp(q1, 'enq');
    if (!cqEval(q1).isFull || cqEval(q1).count !== 5) throw new Error('CQ sacrifice1 full invariant failed');
    let q2 = cqCreateState('size');
    for (let k = 0; k < 6; k++) q2 = cqApplyOp(q2, 'enq');
    if (!cqEval(q2).isFull || cqEval(q2).count !== 6) throw new Error('CQ size full invariant failed');
    let q3 = cqCreateState('tag');
    for (let k = 0; k < 6; k++) q3 = cqApplyOp(q3, 'enq');
    if (!cqEval(q3).isFull || cqEval(q3).count !== 6) throw new Error('CQ tag full invariant failed');
    const qw = cqApplyOp(cqCreateState('sacrifice1'), 'wrap');
    if (qw.front !== 4 || qw.rear !== 1 || cqEval(qw).count !== 3) throw new Error('CQ wrap invariant failed');
    // Verify MVT & xe^-x - a root invariants
    const m1 = computeMvtState('linx', 'ln', 5.0);
    if (Math.abs(m1.diff - Math.LN2) > 1e-6 || m1.xi <= 5.0 || m1.xi >= 10.0) throw new Error('MVT ln(2x)-ln(x) invariant failed');
    const rNeg = computeRootSliderState(-0.1);
    const rTwo = computeRootSliderState(0.2);
    const rTan = computeRootSliderState(Math.exp(-1));
    const rZero = computeRootSliderState(0.45);
    if (rNeg.rootCount !== 1 || rTwo.rootCount !== 2 || !rTan.isTangent || rTan.rootCount !== 1 || rZero.rootCount !== 0) {
      throw new Error('Root slider invariants failed');
    }
    for (const lab of LABS) {
      for (const preset of lab.presets) {
        const steps = lab.build(preset.key);
        if (!Array.isArray(steps) || steps.length < 3) {
          throw new Error(`Lab ${lab.id}/${preset.key} has too few steps`);
        }
        steps.forEach((st, idx) => {
          if (!st.title || !st.action || !st.stateSummary || !st.svg) {
            throw new Error(`Lab ${lab.id}/${preset.key} step ${idx} missing core field`);
          }
          if (!Array.isArray(st.predictOptions) || st.predictAnswer < 0 || st.predictAnswer >= st.predictOptions.length) {
            throw new Error(`Lab ${lab.id}/${preset.key} step ${idx} invalid predict option`);
          }
        });
        report.push({ labId: lab.id, preset: preset.key, stepCount: steps.length });
      }
    }
    return report;
  }

  /* ============================================================================
   * 3. Interactive Tablet UI Renderer (Predict-Before-Reveal + Static Fallback)
   * ========================================================================== */
  const uiState = {
    labId: 'ds05_cll',
    presetKey: 'three',
    stepIdx: 0,
    predictMode: true,
    revealed: false,
    chosenOption: -1,
    showStaticTable: false,
    integralX: 2.2,
    integralShowFamily: true,
    cq: cqCreateState('sacrifice1'),
    mvtStep: 'const1',
    mvtFn: 'sqrt',
    mvtX: 4.0,
    rootA: 0.20,
  };

  function selectLab(labId, presetKey) {
    const res = resolveLab(labId, presetKey) || { lab: LABS[0], presetKey: LABS[0].presets[0].key };
    uiState.labId = res.lab.id;
    uiState.presetKey = res.presetKey;
    uiState.stepIdx = 0;
    uiState.revealed = !uiState.predictMode;
    uiState.chosenOption = -1;
  }

  function mount(container, opts) {
    if (!container) return;
    const normalized = typeof opts === 'string' ? { labId: opts } : opts;
    if (normalized && normalized.labId) {
      const res = resolveLab(normalized.labId, normalized.presetKey);
      if (res && (res.lab.id !== uiState.labId || (normalized.presetKey && res.presetKey !== uiState.presetKey))) {
        selectLab(res.lab.id, res.presetKey);
      }
    }
    render(container);
  }

  function render(container) {
    const { lab, presetKey, steps } = buildSteps(uiState.labId, uiState.presetKey);
    uiState.stepIdx = Math.max(0, Math.min(steps.length - 1, uiState.stepIdx));
    const cur = steps[uiState.stepIdx];
    const showAnswer = !uiState.predictMode || uiState.revealed;

    const topicTabs = LABS.map(item => `
      <button type="button" class="lab-topic-btn${item.id === lab.id ? ' active' : ''}" data-lab-id="${esc(item.id)}">
        <span class="lab-topic-tag">${esc(item.tag)}</span>
        <span class="lab-topic-name">${esc(item.title)}</span>
      </button>
    `).join('');

    const presetBtns = lab.presets.map(pr => `
      <button type="button" class="lab-preset-btn${pr.key === presetKey ? ' active' : ''}" data-lab-preset="${esc(pr.key)}">${esc(pr.label)}</button>
    `).join('');

    const predictHtml = uiState.predictMode ? `
      <div class="lab-predict-box${uiState.revealed ? ' revealed' : ''}">
        <div class="lab-predict-head">
          <span>🎯 先预测，再揭晓（防走马观花）</span>
          ${!uiState.revealed ? '<button type="button" class="mini-btn" data-lab-act="reveal">👀 直接揭示本步结论</button>' : '<span class="lab-revealed-pill">已揭示</span>'}
        </div>
        <p class="lab-predict-q">${esc(cur.predictPrompt)}</p>
        <div class="lab-predict-opts">
          ${cur.predictOptions.map((opt, idx) => {
            let cls = 'lab-opt-btn';
            if (uiState.revealed) {
              if (idx === cur.predictAnswer) cls += ' correct';
              else if (idx === uiState.chosenOption) cls += ' wrong';
            }
            return `<button type="button" class="${cls}" data-lab-opt="${idx}">${String.fromCharCode(65 + idx)}. ${esc(opt)}</button>`;
          }).join('')}
        </div>
      </div>
    ` : '';

    const staticTableHtml = uiState.showStaticTable ? `
      <div class="lab-static-wrap">
        <h4>📋 静态步骤总表（免交互速查回退）</h4>
        <table class="lab-static-tbl">
          <thead><tr><th>步</th><th>标题</th><th>关键状态</th><th>核心代码/公式</th></tr></thead>
          <tbody>
            ${steps.map((s, idx) => `
              <tr class="${idx === uiState.stepIdx ? 'cur-row' : ''}">
                <td>${idx + 1}</td>
                <td>${esc(s.title)}</td>
                <td>${esc(s.stateSummary)}</td>
                <td><code>${esc(s.codeLine)}</code></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : '';

    const integralLiveHtml = (lab.interactiveIntegral && presetKey === 'three_roles') ? (() => {
      const ist = computeIntegralState(uiState.integralX, 0.2);
      const sFixed = computeIntegralState(3.0, 0.2);
      const sVar = computeIntegralState(2.2, 0.2);
      const sFam = computeIntegralState(1.0, 0.2);
      return `
        <div class="lab-integral-panel" id="m08-integral-playground">
          <div class="lab-integral-head">
            <strong>🎛️ 动手拖动上限 x（实时看定积分 vs 变上限函数 F(x) vs 不定积分 +C）</strong>
            <label class="lab-switch"><input type="checkbox" id="lab-integral-family" ${uiState.integralShowFamily ? 'checked' : ''}> 叠加 +C 曲线族</label>
          </div>
          <div class="lab-slider-row">
            <label for="lab-integral-x">上限 x = <strong id="lab-integral-x-val">${ist.x.toFixed(1)}</strong></label>
            <input type="range" id="lab-integral-x" min="0" max="3" step="0.1" value="${ist.x.toFixed(1)}">
            <span class="lab-mono-pill">${esc(ist.monoNote)}</span>
          </div>
          <div class="lab-svg-wrap" id="lab-integral-live-svg">${renderIntegralInteractiveSvg(ist, uiState.integralShowFamily)}</div>
          <div class="lab-integral-metrics">
            <span>定积分 ∫₀³ = <b>1.50</b>（固定常数）</span>
            <span>变上限 F(${ist.x.toFixed(1)}) = <b>${ist.Fx.toFixed(2)}</b>（随 x 变）</span>
            <span>窄条 ΔF = <b>${ist.dF.toFixed(2)}</b> ≈ f(x)·h = <b>${ist.approxStrip.toFixed(2)}</b></span>
            <span>切线斜率 F'(${ist.x.toFixed(1)}) = f(${ist.x.toFixed(1)}) = <b>${ist.fx.toFixed(1)}</b></span>
          </div>
          <details class="lab-static-3frame">
            <summary>🖼️ 静态 3 帧图解对比（免拖动速查回退）</summary>
            <div class="lab-3frame-grid">
              <div class="lab-frame-card"><b>帧 1｜定积分 = 常数 1.5</b>${renderIntegralInteractiveSvg(sFixed, false)}<p>上下限锁死 [0,3]，净有向面积 -0.5 + 2.0 = 1.5，哑变量 t 算完消失。</p></div>
              <div class="lab-frame-card"><b>帧 2｜变上限 F(x) = 函数</b>${renderIntegralInteractiveSvg(sVar, false)}<p>松开上限 x，F(x)=½x²−x；窄条 ΔF≈f(x)·h 直观解释 F'(x)=f(x)。</p></div>
              <div class="lab-frame-card"><b>帧 3｜不定积分 = +C 曲线族</b>${renderIntegralInteractiveSvg(sFam, true)}<p>导数同为 x−1 的全体原函数族，所有曲线在 x=1 处切线斜率均为 0。</p></div>
            </div>
          </details>
        </div>
      `;
    })() : '';

    const cqLiveHtml = (lab.interactiveQueue && presetKey === 'queue_circ') ? (() => {
      const st = uiState.cq;
      const ev = cqEval(st);
      const modes = [
        ['sacrifice1', '方案① 牺牲 1 格（容量 5）'],
        ['size', '方案② 增设 size（容量 6）'],
        ['tag', '方案③ 增设 tag（容量 6）'],
      ];
      return `
        <div class="lab-cq-panel" id="cq-simulator-panel" data-cq-mode="${esc(st.mode)}">
          <div class="lab-cq-head">
            <strong>🎛️ 循环队列 3 约定实时交互模拟器（MaxSize = 6）</strong>
            <div class="lab-cq-modes">
              ${modes.map(([k, lbl]) => `<button type="button" class="lab-mvt-chip${st.mode === k ? ' active' : ''}" data-cq-mode="${k}">${esc(lbl)}</button>`).join('')}
            </div>
          </div>
          <div class="lab-cq-actions">
            <button type="button" class="solid-sm" id="cq-btn-enq" data-cq-op="enq">➕ 入队 Enqueue</button>
            <button type="button" class="ghost-sm" id="cq-btn-deq" data-cq-op="deq">➖ 出队 Dequeue</button>
            <button type="button" class="ghost-sm" id="cq-btn-wrap" data-cq-op="wrap">🔄 演示环回（rear&lt;front）</button>
            <button type="button" class="ghost-sm" id="cq-btn-reset" data-cq-op="reset">↺ 重置空队</button>
          </div>
          <div class="lab-cq-status${st.isErr ? ' is-err' : ''}" id="cq-status-line">${esc(st.lastOp)}</div>
          <div class="lab-svg-wrap" id="cq-live-svg">${renderCircularRingSvg(st)}</div>
          <div class="lab-formula-grid" id="cq-formula-grid">
            <span>当前约定：<b>${esc(ev.modeLabel)}</b></span>
            <span>判空公式：<code>${esc(ev.emptyFormula)}</code> → <b class="${ev.isEmpty ? 'warn' : 'ok'}">${ev.isEmpty ? 'TRUE（队空）' : 'false'}</b></span>
            <span>判满公式：<code>${esc(ev.fullFormula)}</code> → <b class="${ev.isFull ? 'bad' : 'ok'}">${ev.isFull ? 'TRUE（队满）' : 'false'}</b></span>
            <span>队长公式：<b>${esc(ev.lenFormula)}</b>（上限 ${ev.cap}）</span>
          </div>
          <div class="lab-code-line"><code id="cq-code-line">${esc(st.lastCode)}</code></div>
        </div>
      `;
    })() : '';

    const mvtLiveHtml = lab.interactiveMvt ? (presetKey === 'root_slider' ? (() => {
      const rst = computeRootSliderState(uiState.rootA);
      const quicks = [
        [-0.10, 'a = −0.10 (1根)'],
        [0.00, 'a = 0 (临界1根)'],
        [0.20, 'a = 0.20 (2根)'],
        [Number(Math.exp(-1).toFixed(4)), 'a = e⁻¹ ≈ 0.368 (相切!)'],
        [0.45, 'a = 0.45 (0根·连续)'],
      ];
      return `
        <div class="lab-mvt-panel" id="mvt-root-playground">
          <div class="lab-mvt-head">
            <strong>🎛️ 水平线截根滑块：方程 xe⁻ˣ − a = 0 实根数与 1/(xe⁻ˣ − a) 连续性</strong>
            <div class="lab-mvt-quick">
              ${quicks.map(([val, lbl]) => `<button type="button" class="lab-mvt-chip${Math.abs(rst.a - val) < 0.001 ? ' active' : ''}" data-mvt-a="${val}">${esc(lbl)}</button>`).join('')}
            </div>
          </div>
          <div class="lab-slider-row">
            <label for="mvt-a-slider">参数 a = <strong id="mvt-a-val">${rst.a.toFixed(rst.isTangent ? 4 : 2)}</strong></label>
            <input type="range" id="mvt-a-slider" min="-0.25" max="0.55" step="0.01" value="${rst.a.toFixed(2)}">
            <span class="lab-mono-pill" id="mvt-root-pill">实根数：${rst.rootCount}</span>
          </div>
          <div class="lab-svg-wrap" id="mvt-root-svg">${renderXeMinusXSvg(rst)}</div>
          <div class="lab-formula-grid" id="mvt-root-metrics">
            <span>区间状态：<b>${esc(rst.regime)}</b></span>
            <span>实根坐标：<b>${rst.roots.length ? rst.roots.map(r => r.toFixed(3)).join('，') : '无实根'}</b></span>
            <span>右端极限：<code>lim(xe⁻ˣ−a) = ${rst.rightLimit.toFixed(2)}</code></span>
            <span>连续性判定：<b>${esc(rst.contNote)}</b></span>
          </div>
        </div>
      `;
    })() : (() => {
      const mst = computeMvtState(uiState.mvtStep, uiState.mvtFn, uiState.mvtX);
      const stepBtns = [
        ['const1', 'Δ = 1（固定）'],
        ['sinx', 'Δ = sin x（有界变号）'],
        ['sqrtx', 'Δ = √x（慢增无界）'],
        ['linx', 'Δ = x（线性无界）'],
      ];
      const fnBtns = [
        ['sqrt', 'f(x) = √x'],
        ['ln', 'f(x) = ln x'],
      ];
      return `
        <div class="lab-mvt-panel" id="mvt-secant-playground" data-mvt-step="${esc(mst.stepType)}" data-mvt-fn="${esc(mst.fnType)}">
          <div class="lab-mvt-head">
            <strong>🎛️ 拉格朗日中值定理：割线 vs 切线与移动中值点 ξₓ ∈ (x, x+Δ)</strong>
            <div class="lab-mvt-btn-row">
              ${fnBtns.map(([k, lbl]) => `<button type="button" class="lab-mvt-chip${mst.fnType === k ? ' active' : ''}" data-mvt-fn="${k}">${esc(lbl)}</button>`).join('')}
            </div>
          </div>
          <div class="lab-mvt-btn-row">
            ${stepBtns.map(([k, lbl]) => `<button type="button" class="lab-mvt-chip${mst.stepType === k ? ' active' : ''}" data-mvt-step="${k}">${esc(lbl)}</button>`).join('')}
          </div>
          <div class="lab-slider-row">
            <label for="mvt-x-slider">起点 x = <strong id="mvt-x-val">${mst.x.toFixed(1)}</strong></label>
            <input type="range" id="mvt-x-slider" min="1.5" max="20" step="0.5" value="${mst.x.toFixed(1)}">
            <span class="lab-mono-pill" id="mvt-limit-pill">${esc(mst.limitText)}</span>
          </div>
          <div class="lab-svg-wrap" id="mvt-live-svg">${renderMvtSecantSvg(mst)}</div>
          <div class="lab-formula-grid" id="mvt-metrics">
            <span>步长 Δ(${mst.x.toFixed(1)}) = <b>${mst.delta.toFixed(3)}</b></span>
            <span>移动中值点 ξₓ = <b>${mst.xi.toFixed(3)}</b></span>
            <span>割线斜率 = f'(ξₓ) = <b>${mst.secSlope.toFixed(4)}</b>（≠ 左端 f'(x)=${mst.leftSlope.toFixed(4)}）</span>
            <span>差值 f(x+Δ)−f(x) = <b>${mst.diff.toFixed(4)}</b></span>
          </div>
        </div>
      `;
    })()) : '';

    container.innerHTML = `
      <section class="lab-shell" data-lab-active="${esc(lab.id)}" data-lab-step="${uiState.stepIdx}">
        <div class="lab-header">
          <div>
            <h2>⚙️ 数一直观 &amp; 408 机制步进实验室（100% 离线可用）</h2>
            <p class="lab-sub">涵盖高数积分/中值定理直观实验室 + 8 大 408 核心机制确定性模拟 · 支持实时滑块/环形队列模拟与「先预测后揭示 / 静态步骤表」，在线与离线单文件一致运行。</p>
          </div>
          <div class="lab-toggles">
            <label class="lab-switch"><input type="checkbox" id="lab-predict-toggle" ${uiState.predictMode ? 'checked' : ''}> 先预测后揭示</label>
            <button type="button" class="ghost-sm" data-lab-act="toggle-table">${uiState.showStaticTable ? '收起静态总表' : '📋 展开静态步骤表'}</button>
          </div>
        </div>

        <div class="lab-topic-grid" role="tablist">${topicTabs}</div>

        <div class="lab-stage-card">
          <div class="lab-stage-top">
            <div>
              <h3>${esc(lab.title)}</h3>
              <p class="lab-stage-sub">${esc(lab.subtitle)}</p>
            </div>
            <div class="lab-preset-row">${presetBtns}</div>
          </div>

          ${integralLiveHtml}
          ${cqLiveHtml}
          ${mvtLiveHtml}

          <div class="lab-controls">
            <button type="button" class="ghost-sm" data-lab-act="reset" ${uiState.stepIdx === 0 ? 'disabled' : ''}>⏮ 重置</button>
            <button type="button" class="ghost-sm" data-lab-act="prev" ${uiState.stepIdx === 0 ? 'disabled' : ''}>◀ 上一步</button>
            <span class="lab-step-badge" id="lab-step-indicator">第 ${uiState.stepIdx + 1} / ${steps.length} 步</span>
            <button type="button" class="solid-sm" data-lab-act="next" ${uiState.stepIdx >= steps.length - 1 ? 'disabled' : ''}>下一步 ▶</button>
            <button type="button" class="ghost-sm" data-lab-act="last" ${uiState.stepIdx >= steps.length - 1 ? 'disabled' : ''}>末步 ⏭</button>
          </div>

          <div class="lab-visual-box">
            <div class="lab-step-title">${esc(cur.title)}</div>
            <div class="lab-step-action">${esc(cur.action)}</div>
            <div class="lab-svg-wrap">${cur.svg}</div>
            <div class="lab-state-bar">${esc(cur.stateSummary)}</div>
          </div>

          ${predictHtml}

          <div class="lab-detail-box${showAnswer ? '' : ' is-masked'}">
            ${showAnswer ? `
              <div class="lab-code-line"><code>${esc(cur.codeLine)}</code></div>
              <p class="lab-detail-text">${esc(cur.detail)}</p>
            ` : '<p class="lab-mask-hint">先在上方点选你的预测判断（或点「直接揭示」），即可展开本步原理解析与关键代码行。</p>'}
          </div>

          ${staticTableHtml}
        </div>
      </section>
    `;

    // Bind events cleanly without leaking global listeners
    container.querySelectorAll('[data-lab-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectLab(btn.dataset.labId);
        render(container);
      });
    });
    container.querySelectorAll('[data-lab-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectLab(uiState.labId, btn.dataset.labPreset);
        render(container);
      });
    });
    container.querySelectorAll('[data-lab-opt]').forEach(btn => {
      btn.addEventListener('click', () => {
        uiState.chosenOption = Number(btn.dataset.labOpt);
        uiState.revealed = true;
        render(container);
      });
    });
    const predToggle = container.querySelector('#lab-predict-toggle');
    if (predToggle) {
      predToggle.addEventListener('change', () => {
        uiState.predictMode = predToggle.checked;
        uiState.revealed = !uiState.predictMode;
        uiState.chosenOption = -1;
        render(container);
      });
    }
    const xSlider = container.querySelector('#lab-integral-x');
    if (xSlider) {
      xSlider.addEventListener('input', () => {
        uiState.integralX = Number(xSlider.value);
        const ist = computeIntegralState(uiState.integralX);
        const xValEl = container.querySelector('#lab-integral-x-val');
        const monoEl = container.querySelector('.lab-mono-pill');
        const svgEl = container.querySelector('#lab-integral-live-svg');
        const metEl = container.querySelector('.lab-integral-metrics');
        if (xValEl) xValEl.textContent = ist.x.toFixed(1);
        if (monoEl) monoEl.textContent = ist.monoNote;
        if (svgEl) svgEl.innerHTML = renderIntegralInteractiveSvg(ist, uiState.integralShowFamily);
        if (metEl) {
          metEl.innerHTML = `
            <span>定积分 ∫₀³ = <b>1.50</b>（固定常数）</span>
            <span>变上限 F(${ist.x.toFixed(1)}) = <b>${ist.Fx.toFixed(2)}</b>（随 x 变）</span>
            <span>窄条 ΔF = <b>${ist.dF.toFixed(2)}</b> ≈ f(x)·h = <b>${ist.approxStrip.toFixed(2)}</b></span>
            <span>切线斜率 F'(${ist.x.toFixed(1)}) = f(${ist.x.toFixed(1)}) = <b>${ist.fx.toFixed(1)}</b></span>
          `;
        }
      });
    }
    const famToggle = container.querySelector('#lab-integral-family');
    if (famToggle) {
      famToggle.addEventListener('change', () => {
        uiState.integralShowFamily = famToggle.checked;
        render(container);
      });
    }
    // v24.2 Circular Queue live simulator bindings
    container.querySelectorAll('[data-cq-mode]').forEach(btn => {
      if (btn.id === 'cq-simulator-panel') return;
      btn.addEventListener('click', () => {
        uiState.cq = cqApplyOp(uiState.cq, 'mode', btn.dataset.cqMode);
        render(container);
      });
    });
    container.querySelectorAll('[data-cq-op]').forEach(btn => {
      btn.addEventListener('click', () => {
        uiState.cq = cqApplyOp(uiState.cq, btn.dataset.cqOp);
        render(container);
      });
    });
    // v24.2 MVT Secant & Step-Size live simulator bindings
    container.querySelectorAll('[data-mvt-step]').forEach(btn => {
      if (btn.id === 'mvt-secant-playground') return;
      btn.addEventListener('click', () => {
        uiState.mvtStep = btn.dataset.mvtStep;
        render(container);
      });
    });
    container.querySelectorAll('[data-mvt-fn]').forEach(btn => {
      if (btn.id === 'mvt-secant-playground') return;
      btn.addEventListener('click', () => {
        uiState.mvtFn = btn.dataset.mvtFn;
        render(container);
      });
    });
    const mvtXSlider = container.querySelector('#mvt-x-slider');
    if (mvtXSlider) {
      mvtXSlider.addEventListener('input', () => {
        uiState.mvtX = Number(mvtXSlider.value);
        const mst = computeMvtState(uiState.mvtStep, uiState.mvtFn, uiState.mvtX);
        const xv = container.querySelector('#mvt-x-val');
        const lp = container.querySelector('#mvt-limit-pill');
        const sv = container.querySelector('#mvt-live-svg');
        const mt = container.querySelector('#mvt-metrics');
        if (xv) xv.textContent = mst.x.toFixed(1);
        if (lp) lp.textContent = mst.limitText;
        if (sv) sv.innerHTML = renderMvtSecantSvg(mst);
        if (mt) {
          mt.innerHTML = `
            <span>步长 Δ(${mst.x.toFixed(1)}) = <b>${mst.delta.toFixed(3)}</b></span>
            <span>移动中值点 ξₓ = <b>${mst.xi.toFixed(3)}</b></span>
            <span>割线斜率 = f'(ξₓ) = <b>${mst.secSlope.toFixed(4)}</b>（≠ 左端 f'(x)=${mst.leftSlope.toFixed(4)}）</span>
            <span>差值 f(x+Δ)−f(x) = <b>${mst.diff.toFixed(4)}</b></span>
          `;
        }
      });
    }
    container.querySelectorAll('[data-mvt-a]').forEach(btn => {
      btn.addEventListener('click', () => {
        uiState.rootA = Number(btn.dataset.mvtA);
        render(container);
      });
    });
    const mvtASlider = container.querySelector('#mvt-a-slider');
    if (mvtASlider) {
      mvtASlider.addEventListener('input', () => {
        uiState.rootA = Number(mvtASlider.value);
        const rst = computeRootSliderState(uiState.rootA);
        const av = container.querySelector('#mvt-a-val');
        const rp = container.querySelector('#mvt-root-pill');
        const sv = container.querySelector('#mvt-root-svg');
        const mt = container.querySelector('#mvt-root-metrics');
        if (av) av.textContent = rst.a.toFixed(rst.isTangent ? 4 : 2);
        if (rp) rp.textContent = `实根数：${rst.rootCount}`;
        if (sv) sv.innerHTML = renderXeMinusXSvg(rst);
        if (mt) {
          mt.innerHTML = `
            <span>区间状态：<b>${esc(rst.regime)}</b></span>
            <span>实根坐标：<b>${rst.roots.length ? rst.roots.map(r => r.toFixed(3)).join('，') : '无实根'}</b></span>
            <span>右端极限：<code>lim(xe⁻ˣ−a) = ${rst.rightLimit.toFixed(2)}</code></span>
            <span>连续性判定：<b>${esc(rst.contNote)}</b></span>
          `;
        }
      });
    }
    container.querySelectorAll('[data-lab-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.labAct;
        if (act === 'reset') {
          uiState.stepIdx = 0;
          uiState.revealed = !uiState.predictMode;
          uiState.chosenOption = -1;
        } else if (act === 'prev' && uiState.stepIdx > 0) {
          uiState.stepIdx -= 1;
          uiState.revealed = !uiState.predictMode;
          uiState.chosenOption = -1;
        } else if (act === 'next' && uiState.stepIdx < steps.length - 1) {
          uiState.stepIdx += 1;
          uiState.revealed = !uiState.predictMode;
          uiState.chosenOption = -1;
        } else if (act === 'last') {
          uiState.stepIdx = steps.length - 1;
          uiState.revealed = !uiState.predictMode;
          uiState.chosenOption = -1;
        } else if (act === 'reveal') {
          uiState.revealed = true;
        } else if (act === 'toggle-table') {
          uiState.showStaticTable = !uiState.showStaticTable;
        }
        render(container);
      });
    });
  }

  const api = {
    LABS,
    LAB_BY_ID,
    LAB_ALIASES,
    resolveLab,
    buildSteps,
    computeKmpTables,
    computeIntegralState,
    computeMvtState,
    computeRootSliderState,
    cqCreateState,
    cqEval,
    cqApplyOp,
    verifyAll,
    selectLab,
    mount,
    getLabMeta: id => (resolveLab(id)?.lab || LAB_BY_ID[id] || null),
    getState: () => Object.assign({}, uiState),
  };

  if (typeof window !== 'undefined') window.CS408Lab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
