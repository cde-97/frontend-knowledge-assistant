# Vue 面试题测试文档

> 用途：这是一份用于测试 Markdown embedded 渲染效果的 Vue 面试题文档，包含标题、目录、列表、表格、代码块、引用、任务题和折叠问答。

## 目录

- [一、基础概念](#一基础概念)
- [二、响应式原理](#二响应式原理)
- [三、组件通信](#三组件通信)
- [四、Composition API](#四composition-api)
- [五、Vue Router](#五vue-router)
- [六、Pinia / 状态管理](#六pinia--状态管理)
- [七、性能优化](#七性能优化)
- [八、工程化与实战](#八工程化与实战)
- [九、代码题](#九代码题)
- [十、综合项目题](#十综合项目题)

---

## 一、基础概念

### 1. Vue 是什么？它和传统 DOM 操作有什么区别？

**考察点：**

- 声明式渲染
- 数据驱动视图
- 组件化
- 虚拟 DOM

**参考回答：**

Vue 是一个用于构建用户界面的渐进式 JavaScript 框架。它通过声明式模板和响应式系统，让开发者关注状态和业务逻辑，而不是频繁手动操作 DOM。

```vue
<template>
  <button @click="count++">Clicked {{ count }} times</button>
</template>

<script setup>
import { ref } from 'vue'

const count = ref(0)
</script>
```

---

### 2. `v-if` 和 `v-show` 有什么区别？

| 对比项 | v-if | v-show |
| --- | --- | --- |
| 渲染方式 | 条件为真时才创建 DOM | 始终创建 DOM |
| 切换方式 | 创建 / 销毁节点 | CSS `display` 切换 |
| 初始成本 | 较低 | 较高 |
| 切换成本 | 较高 | 较低 |
| 适用场景 | 条件很少变化 | 频繁显示隐藏 |

**追问：** 如果一个弹窗会频繁打开关闭，你会选择 `v-if` 还是 `v-show`？为什么？

---

### 3. `computed` 和 `watch` 的区别是什么？

- `computed` 用于根据已有状态派生新值，具有缓存。
- `watch` 用于监听状态变化并执行副作用，例如请求接口、操作本地缓存等。

```js
const fullName = computed(() => `${firstName.value} ${lastName.value}`)

watch(userId, async (id) => {
  user.value = await fetchUser(id)
})
```

**注意：** 如果只是得到一个派生值，优先使用 `computed`。

---

## 二、响应式原理

### 4. Vue 2 和 Vue 3 的响应式实现有什么区别？

| 版本 | 核心 API | 特点 |
| --- | --- | --- |
| Vue 2 | `Object.defineProperty` | 无法直接监听新增属性和数组索引变化 |
| Vue 3 | `Proxy` | 可拦截更多操作，响应式能力更完整 |

**Vue 3 响应式简化流程：**

1. 使用 `reactive()` 创建代理对象。
2. 读取属性时触发依赖收集。
3. 修改属性时触发依赖更新。
4. 相关组件重新渲染。

---

### 5. `ref` 和 `reactive` 有什么区别？

```js
const count = ref(0)
const user = reactive({
  name: 'Ada',
  age: 28
})
```

| API | 适合数据 | 访问方式 |
| --- | --- | --- |
| `ref` | 基础类型或单个值 | JS 中使用 `.value` |
| `reactive` | 对象、数组、Map 等 | 直接访问属性 |

**常见陷阱：**

```js
const state = reactive({ count: 0 })
const { count } = state

// count 会丢失响应式连接
```

如果需要解构，可以使用：

```js
const { count } = toRefs(state)
```

---

## 三、组件通信

### 6. Vue 中常见的组件通信方式有哪些？

- `props` / `emit`
- `v-model`
- `provide` / `inject`
- `defineExpose`
- Pinia / Vuex
- 路由参数
- 事件总线，Vue 3 中不推荐作为常规方案

### 7. `props` 为什么不建议在子组件中直接修改？

`props` 是父组件传入子组件的数据。子组件直接修改会破坏单向数据流，导致数据来源不清晰，也可能在父组件重新渲染时被覆盖。

推荐做法：

```vue
<script setup>
const props = defineProps({
  modelValue: String
})

const emit = defineEmits(['update:modelValue'])

function updateValue(value) {
  emit('update:modelValue', value)
}
</script>
```

---

## 四、Composition API

### 8. 为什么 Vue 3 引入 Composition API？

**核心原因：**

- 更好地组织复杂逻辑
- 更容易复用逻辑
- 更好的 TypeScript 支持
- 避免 Options API 中逻辑按选项分散的问题

```js
export function useCounter() {
  const count = ref(0)
  const increment = () => count.value++

  return {
    count,
    increment
  }
}
```

---

### 9. `setup` 在组件生命周期中什么时候执行？

`setup` 在组件实例创建之前执行，此时不能访问 `this`。

```js
export default {
  setup() {
    console.log(this) // undefined
  }
}
```

---

## 五、Vue Router

### 10. 前端路由的 hash 模式和 history 模式有什么区别？

| 模式 | URL 示例 | 服务端配置 |
| --- | --- | --- |
| hash | `/app/#/user/1` | 通常不需要额外配置 |
| history | `/app/user/1` | 需要服务端 fallback 到 `index.html` |

**追问：** history 模式刷新页面 404 怎么解决？

参考方向：配置 Nginx、Node 服务或静态托管平台，让未知路径返回前端入口文件。

---

### 11. 路由守卫有哪些常见使用场景？

- 登录鉴权
- 页面权限校验
- 动态标题
- 埋点统计
- 离开页面前确认

```js
router.beforeEach((to) => {
  if (to.meta.requiresAuth && !isLoggedIn()) {
    return '/login'
  }
})
```

---

## 六、Pinia / 状态管理

### 12. 为什么需要状态管理？

当多个页面或组件共享同一份状态时，单纯依赖 props 逐层传递会让代码变复杂。状态管理库可以集中维护共享状态、派生状态和业务动作。

```js
import { defineStore } from 'pinia'

export const useUserStore = defineStore('user', {
  state: () => ({
    token: '',
    profile: null
  }),
  getters: {
    isLoggedIn: (state) => Boolean(state.token)
  },
  actions: {
    logout() {
      this.token = ''
      this.profile = null
    }
  }
})
```

---

## 七、性能优化

### 13. Vue 项目中有哪些常见性能优化手段？

- 合理使用 `v-if` 和 `v-show`
- 列表渲染添加稳定的 `key`
- 大列表使用虚拟滚动
- 路由懒加载
- 组件懒加载
- 使用 `computed` 避免重复计算
- 拆分过大的组件
- 避免不必要的深度监听
- 使用 `markRaw`、`shallowRef`、`shallowReactive` 控制响应式开销

### 14. 为什么 `v-for` 的 `key` 不推荐使用数组索引？

当列表顺序变化、插入或删除元素时，索引无法稳定标识同一项，可能导致组件状态复用错误。

```vue
<!-- 不推荐 -->
<li v-for="(item, index) in list" :key="index">
  {{ item.name }}
</li>

<!-- 推荐 -->
<li v-for="item in list" :key="item.id">
  {{ item.name }}
</li>
```

---

## 八、工程化与实战

### 15. Vue 项目中如何做权限控制？

常见方案：

1. 登录后获取用户信息和权限列表。
2. 根据权限生成可访问路由。
3. 在路由守卫中校验访问权限。
4. 在页面或组件中通过指令控制按钮级权限。

```js
app.directive('permission', {
  mounted(el, binding) {
    const permissions = getCurrentUserPermissions()

    if (!permissions.includes(binding.value)) {
      el.remove()
    }
  }
})
```

---

### 16. Vue 项目如何处理接口请求？

可以封装统一的 HTTP 客户端，集中处理：

- baseURL
- token 注入
- 错误提示
- 登录过期
- loading 状态
- 请求取消

```js
import axios from 'axios'

const http = axios.create({
  baseURL: '/api',
  timeout: 10000
})

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  return config
})
```

---

## 九、代码题

### 17. 实现一个 `useLocalStorage`

要求：

- 支持默认值
- 自动读写 `localStorage`
- 返回响应式数据

```js
import { ref, watch } from 'vue'

export function useLocalStorage(key, defaultValue) {
  const raw = localStorage.getItem(key)
  const state = ref(raw ? JSON.parse(raw) : defaultValue)

  watch(
    state,
    (value) => {
      localStorage.setItem(key, JSON.stringify(value))
    },
    { deep: true }
  )

  return state
}
```

**追问：**

- 如果 `JSON.parse` 报错怎么办？
- SSR 环境下如何处理 `localStorage` 不存在？
- 多标签页之间如何同步？

---

### 18. 写一个防抖函数并在 Vue 中使用

```js
function debounce(fn, delay = 300) {
  let timer = null

  return function (...args) {
    clearTimeout(timer)
    timer = setTimeout(() => {
      fn.apply(this, args)
    }, delay)
  }
}
```

Vue 中使用：

```vue
<script setup>
import { onBeforeUnmount } from 'vue'

let timer = null

function search(keyword) {
  clearTimeout(timer)
  timer = setTimeout(() => {
    console.log('search:', keyword)
  }, 300)
}

onBeforeUnmount(() => {
  clearTimeout(timer)
})
</script>
```

---

## 十、综合项目题

### 19. 设计一个后台管理系统的前端架构

候选人需要说明：

- 技术选型：Vue 3、Vite、Vue Router、Pinia、TypeScript
- 路由设计：静态路由、动态路由、权限路由
- 状态管理：用户、权限、全局配置、缓存状态
- 请求封装：统一错误处理、token 刷新、接口类型
- UI 组件：基础组件、业务组件、表单组件
- 性能优化：懒加载、虚拟列表、缓存、分包
- 测试策略：单元测试、组件测试、端到端测试

### 20. 你如何排查一个 Vue 页面首屏加载很慢的问题？

排查方向：

1. 使用浏览器 Performance 和 Network 面板定位瓶颈。
2. 检查打包体积，分析 vendor chunk。
3. 对大依赖做按需加载。
4. 图片资源压缩和懒加载。
5. 路由懒加载。
6. 检查接口是否阻塞首屏。
7. 服务端开启 gzip 或 brotli。
8. 使用 CDN 缓存静态资源。

---

## 附：面试评分表

| 维度 | 低分表现 | 高分表现 |
| --- | --- | --- |
| 基础概念 | 只能背 API | 能说明使用场景和取舍 |
| 响应式原理 | 只知道 ref/reactive | 能讲清依赖收集和触发更新 |
| 工程经验 | 缺少项目实践 | 能结合真实问题展开 |
| 性能意识 | 只会说懒加载 | 能定位瓶颈并给出方案 |
| 代码能力 | 思路混乱 | 代码清晰且考虑边界 |

---

<details>
<summary>Bonus：高级追问题</summary>

1. Vue 的 scheduler 解决了什么问题？
2. `nextTick` 的原理和使用场景是什么？
3. `KeepAlive` 的缓存策略是什么？
4. 如何设计一个动态表单渲染器？
5. SSR 和 CSR 在 Vue 项目中的差异是什么？

</details>

