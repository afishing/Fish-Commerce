<template>
  <div class="product-list-container">
    <!-- 头部导航 -->
    <AppHeader />

    <div class="main-content">
      <!-- 侧边栏筛选 -->
      <el-aside width="240px" class="sidebar">
        <el-card class="category-card">
          <template #header>
            <div class="category-header">
              <el-icon :size="20"><Grid /></el-icon>
              <span>商品分类</span>
            </div>
          </template>
          <el-menu :default-active="selectedCategory.toString()" class="category-menu">
            <el-menu-item v-for="cat in categories" :key="cat.id" :index="cat.id.toString()" @click="handleCategoryChange(cat.id)">
              <span class="category-icon">{{ cat.icon }}</span>
              <span>{{ cat.name }}</span>
            </el-menu-item>
          </el-menu>
        </el-card>

      </el-aside>

      <!-- 商品列表 -->
      <el-main class="product-main">
        <!-- 工具栏 -->
        <el-card class="toolbar">
          <el-row justify="space-between" align="middle">
            <el-col :xs="24" :sm="15">
              <el-input v-model="searchKeyword" placeholder="搜索商品名称或描述..." class="search-input" clearable @keyup.enter="handleSearch" @clear="handleClearSearch" size="large">
                <template #prefix>
                  <el-icon><Search /></el-icon>
                </template>
                <template #append>
                  <el-button @click="handleSearch" type="primary">搜索</el-button>
                </template>
              </el-input>
              <el-tag v-if="searchKeyword" class="query-tag" type="info" closable @close="handleClearSearch">
                关键词: {{ searchKeyword }}
              </el-tag>
            </el-col>
            <el-col :xs="24" :sm="9" class="sort-products">
              <el-select v-model="sortBy" placeholder="请选择" style="width: 150px" @change="fetchProducts">
                <el-option label="默认排序" value="default" />
                <el-option label="价格升序" value="price-asc" />
                <el-option label="价格降序" value="price-desc" />
                <el-option label="销量优先" value="sales" />
              </el-select>
            </el-col>
          </el-row>
          <!-- 标签筛选（多选） -->
          <div v-if="tagList.length > 0" class="tag-filter-bar">
            <span class="tag-filter-label">
              <el-icon><PriceTag /></el-icon> 标签筛选：
            </span>
            <div class="tag-filter-list">
              <el-tag
                v-for="tag in tagList"
                :key="tag.id"
                class="tag-filter-item"
                :class="{ 'tag-active': selectedTagIds.includes(tag.id) }"
                :style="selectedTagIds.includes(tag.id)
                  ? { backgroundColor: tag.color, color: '#fff', borderColor: tag.color }
                  : { backgroundColor: tag.color + '15', color: tag.color, borderColor: tag.color + '40' }"
                @click="handleTagFilter(tag.id)"
              >
                <el-icon v-if="selectedTagIds.includes(tag.id)" style="margin-right:2px"><Check /></el-icon>
                {{ tag.name }}
              </el-tag>
              <el-tag
                v-if="selectedTagIds.length > 0"
                class="tag-filter-item tag-clear"
                @click="clearAllTags"
              >
                <el-icon><Close /></el-icon> 清除 ({{ selectedTagIds.length }})
              </el-tag>
            </div>
          </div>
        </el-card>

        <div v-if="compared.length" class="compare-bar">
          <strong role="status">已选 {{ compared.length }} / {{ compareLimit }} 件</strong>
          <el-tag v-for="item in compared" :key="item.id" closable @close="toggleComparison(item)">
            {{ item.name }}
          </el-tag>
          <el-button type="primary" :disabled="compared.length < 2" @click="compareOpen = true">
            {{ compared.length < 2 ? '再选一件即可对比' : '对比商品' }}
          </el-button>
          <el-button text @click="clearComparison">清空</el-button>
        </div>

        <!-- 加载状态 -->
        <el-skeleton v-if="loading" :rows="5" animated style="margin-top: 20px" />

        <!-- 商品网格 -->
        <el-row v-else-if="products.length > 0" class="product-grid">
          <el-col :xs="24" :sm="12" :md="12" :lg="8" :xl="6" v-for="product in products" :key="product.id">
            <el-card shadow="never" class="product-card" @click="$router.push(`/products/${product.id}`)">
              <div class="product-image-wrapper">
                <img :src="getImageUrl(product.mainImage)" :alt="product.name" loading="lazy" class="product-image" />
                <div class="product-badge" v-if="product.sales > 500">
                  <el-icon><Trophy /></el-icon> 热卖
                </div>
                <div class="product-hover-btn">
                  <el-button type="primary" size="small" round @click.stop="addToCart(product)">加入购物车</el-button>
                </div>
              </div>
              <div class="product-info">
                <h3>{{ product.name }}</h3>
                <p class="desc">{{ product.description }}</p>
                <div class="price-row">
                  <div class="current-price">
                    <span class="price-symbol">¥</span>
                    <span class="price">{{ product.price }}</span>
                  </div>
                  <span class="original-price" v-if="product.originalPrice">¥{{ product.originalPrice }}</span>
                </div>
                <p class="product-unit" v-if="product.weight">
                  {{ product.weight }}<template v-if="pricePerKg(product) !== null"> · 约 ¥{{ pricePerKg(product).toFixed(2) }}/kg</template>
                </p>
                <div class="sales-info">
                  <el-icon><User /></el-icon>
                  <span>已售 {{ product.sales }} 件</span>
                  <el-button class="compare-action" size="small" plain
                    :type="isCompared(product) ? 'primary' : 'default'"
                    :aria-pressed="isCompared(product)"
                    @click.stop="toggleComparison(product)">
                    {{ isCompared(product) ? '取消对比' : '加入对比' }}
                  </el-button>
                </div>
              </div>
            </el-card>
          </el-col>
        </el-row>

        <el-empty v-else-if="loadFailed" description="商品加载失败，请稍后重试">
          <el-button type="primary" @click="fetchProducts">重新加载</el-button>
        </el-empty>

        <!-- 空状态 -->
        <el-empty v-else description="暂无商品">
          <el-button type="primary" @click="showAllProducts">查看全部商品</el-button>
        </el-empty>

        <!-- 分页 -->
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[8, 12, 16, 24]"
          layout="total, sizes, prev, pager, next, jumper"
          :pager-count="5"
          background
          class="pagination"
          @size-change="fetchProducts"
          @current-change="fetchProducts"
        />
      </el-main>
    </div>
    <el-dialog v-model="compareOpen" title="商品对比" width="min(920px, 94vw)" :z-index="10010" append-to-body>
      <p class="compare-note">每公斤参考价按标价和标注的单份净重折算。范围、多件装或单位不明确时不折算。具体规格和价格以详情页为准。</p>
      <div class="compare-links">
        <el-button @click="copyComparison" size="small">复制对比链接</el-button>
        <span>仅含商品编号，打开时重新获取商品信息</span>
      </div>
      <el-input v-if="manualLink" :model-value="manualLink" aria-label="对比链接"
                readonly @focus="$event.target.select()" />
      <div v-if="manualLink" role="status" class="compare-links">请选中上方链接手动复制</div>
      <div class="compare-scroll" tabindex="0" role="region" aria-label="左右滚动查看全部商品">
        <table class="compare-table" aria-label="已选商品对比">
          <thead>
            <tr>
              <th scope="col">商品</th>
              <th v-for="item in compared" :key="item.id" scope="col">
                <router-link :to="'/products/' + item.id">{{ item.name }}</router-link>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">标价</th>
              <td v-for="item in compared" :key="item.id">
                {{ comparisonPrice(item) === null ? '暂无' : '¥' + item.price }}
                <el-tag v-if="isLowestPrice(item)" size="small" type="success">最低标价</el-tag>
              </td>
            </tr>
            <tr>
              <th scope="row">净重</th>
              <td v-for="item in compared" :key="item.id">{{ item.weight || '暂无' }}</td>
            </tr>
            <tr>
              <th scope="row">每公斤</th>
              <td v-for="item in compared" :key="item.id">
                {{ pricePerKg(item) === null ? '不折算' : '约 ¥' + pricePerKg(item).toFixed(2) }}
                <el-tag v-if="isLowestPerKg(item)" size="small" type="success">最低单价</el-tag>
              </td>
            </tr>
            <tr>
              <th scope="row">库存</th>
              <td v-for="item in compared" :key="item.id">
                {{ item.stock == null ? '暂无' : Number(item.stock) > 0 ? item.stock + ' 件' : '暂时无货' }}
              </td>
            </tr>
            <tr>
              <th scope="row">产地</th>
              <td v-for="item in compared" :key="item.id">{{ item.origin || '暂无' }}</td>
            </tr>
            <tr>
              <th scope="row">保存条件</th>
              <td v-for="item in compared" :key="item.id">{{ item.storage || '暂无' }}</td>
            </tr>
            <tr>
              <th scope="row">销量</th>
              <td v-for="item in compared" :key="item.id">{{ item.sales ?? '暂无' }}</td>
            </tr>
            <tr>
              <th scope="row">介绍</th>
              <td v-for="item in compared" :key="item.id">{{ item.description || '暂无' }}</td>
            </tr>
            <tr>
              <th scope="row">操作</th>
              <td v-for="item in compared" :key="item.id">
                <el-button size="small" @click="toggleComparison(item)">移出对比</el-button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Search, Grid, Sort, List, Top, Bottom, TrendCharts, Trophy, User, ShoppingCart, PriceTag, Close, Check } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import AppHeader from '@/components/AppHeader.vue'
import { getProductList, getProductDetail } from '@/api/product'
import { addToCart as addToCartApi } from '@/api/cart'
import { getImageUrl } from '@/utils/image'
import { getAllTags } from '@/api/tag'
import { getCategoryList } from '@/api/category'

const router = useRouter()
const route = useRoute()

const categories = reactive([{ id: 0, name: '全部', icon: '📋' }])

const selectedCategory = ref(0)
const searchKeyword = ref('')
const sortBy = ref('default')
const currentPage = ref(1)
const pageSize = ref(12)
const total = ref(0)
const loading = ref(false)
const loadFailed = ref(false)
const selectedTagIds = ref([])
const tagList = ref([])

const products = reactive([])
let latestRequest = 0

// 当前列表页内保存已选商品，切换分页或筛选时仍可对比。
const compareLimit = 4
const compared = ref([])
const compareOpen = ref(false)
const manualLink = ref('')
let comparisonRevision = 0

const isCompared = product => compared.value.some(item => String(item.id) === String(product.id))

const resetSharedLink = () => {
  comparisonRevision++
  manualLink.value = ''
  if (route.query.compare !== undefined) {
    const query = { ...route.query }
    delete query.compare
    router.replace({ query })
  }
}

const toggleComparison = product => {
  if (isCompared(product)) {
    resetSharedLink()
    compared.value = compared.value.filter(item => String(item.id) !== String(product.id))
    if (compared.value.length < 2) compareOpen.value = false
    return
  }
  if (compared.value.length >= compareLimit) {
    ElMessage.warning('一次最多对比 4 件商品，请先移出一件')
    return
  }
  resetSharedLink()
  compared.value.push(product)
}

const clearComparison = () => {
  resetSharedLink()
  compared.value = []
  compareOpen.value = false
}

const comparisonPrice = item => {
  if (!['string', 'number'].includes(typeof item.price)) return null
  const raw = String(item.price).trim()
  const price = Number(raw)
  return /^\d+(?:\.\d+)?$/.test(raw) && Number.isFinite(price) ? price : null
}

// 只解析商品明确标注的单份净重，不能从名称、可选规格或范围猜测。
const pricePerKg = item => {
  const match = /^(\d+(?:\.\d+)?)\s*(kg|千克|公斤|g|克)(?:\s*[/／]\s*[份盒袋箱条包瓶罐件只桶])?$/i
    .exec(String(item.weight ?? '').trim())
  const price = comparisonPrice(item)
  if (!match || price === null) return null
  const kg = Number(match[1]) / (/^(g|克)$/i.test(match[2]) ? 1000 : 1)
  if (!Number.isFinite(kg) || kg <= 0) return null
  const cents = Math.round(price / kg * 100)
  return Number.isSafeInteger(cents) ? cents / 100 : null
}

const isMinimum = (item, measure) => {
  const values = compared.value.map(measure).filter(value => value !== null)
  return values.length >= 2 && measure(item) === Math.min(...values)
}
const isLowestPrice = item => isMinimum(item, comparisonPrice)
const isLowestPerKg = item => isMinimum(item, pricePerKg)

const comparisonIds = raw => {
  if (typeof raw !== 'string' || raw.length > 80) return []
  const parts = raw.split(',')
  if (parts.length > compareLimit ||
      parts.some(id => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))) return []
  const ids = [...new Set(parts)]
  return ids.length >= 2 ? ids : []
}

const comparisonLink = () => {
  const ids = comparisonIds(compared.value.map(item => item.id).join(','))
  if (ids.length !== compared.value.length || ids.length < 2) return ''
  const target = router.resolve({ path: '/products', query: { compare: ids.join(',') } })
  return new URL(target.href, window.location.origin).href
}

const copyComparison = async () => {
  const link = comparisonLink()
  if (!link) return ElMessage.warning('商品编号不完整，无法生成对比链接')
  const revision = comparisonRevision
  try {
    await navigator.clipboard.writeText(link)
    if (revision !== comparisonRevision) return
    manualLink.value = ''
    ElMessage.success('对比链接已复制')
  } catch {
    if (revision === comparisonRevision) manualLink.value = link
  }
}

const restoreComparison = async raw => {
  const ids = comparisonIds(raw)
  if (!ids.length) return
  const revision = ++comparisonRevision
  const results = await Promise.allSettled(ids.map(id => getProductDetail(id)))
  if (revision !== comparisonRevision) return
  const available = []
  results.forEach((result, index) => {
    const product = result.status === 'fulfilled' && result.value?.data
    if (product && String(product.id) === ids[index] && (product.status == null || Number(product.status) === 1)) {
      available.push(product)
    }
  })
  compared.value = available
  compareOpen.value = available.length >= 2
  if (available.length < ids.length) {
    ElMessage.warning('部分商品已下架或无法加载，仅保留可查看的商品')
  }
}

onUnmounted(() => {
  comparisonRevision++
  latestRequest++
})

// 获取商品列表
const fetchProducts = async () => {
  // 快速切换筛选或页码时，只有最后一次请求可以更新列表和加载状态。
  const requestId = ++latestRequest
  loading.value = true
  loadFailed.value = false
  try {
    const params = {
      page: currentPage.value,
      size: pageSize.value,
      keyword: searchKeyword.value || undefined
    }
    
    // 分类筛选
    if (selectedCategory.value > 0) {
      params.categoryId = selectedCategory.value
    }
    
    // 标签筛选（多选）
    if (selectedTagIds.value && selectedTagIds.value.length > 0) {
      params.tagIds = selectedTagIds.value.join(',')
    }
    
    // 排序参数
    if (sortBy.value && sortBy.value !== 'default') {
      params.sortBy = sortBy.value
    }
    
    const res = await getProductList(params)
    if (requestId !== latestRequest) return
    // 后端返回的是 PageResult，包含 data, total, page, size
    products.splice(0, products.length, ...res.data.data)
    compared.value = compared.value.map(item => products.find(row => String(row.id) === String(item.id)) || item)
    total.value = res.data.total
  } catch (error) {
    if (requestId !== latestRequest) return
    products.splice(0)
    total.value = 0
    loadFailed.value = true
    console.error('获取商品列表失败:', error)
  } finally {
    if (requestId === latestRequest) loading.value = false
  }
}

// 标签筛选（多选）
const handleTagFilter = (tagId) => {
  const index = selectedTagIds.value.indexOf(tagId)
  if (index > -1) {
    selectedTagIds.value.splice(index, 1)
  } else {
    selectedTagIds.value.push(tagId)
  }
  selectedCategory.value = 0
  currentPage.value = 1
  fetchProducts()
}

// 清除所有标签筛选
const clearAllTags = () => {
  selectedTagIds.value = []
  currentPage.value = 1
  fetchProducts()
}

// 分类切换
const handleCategoryChange = (categoryId) => {
  selectedCategory.value = categoryId
  currentPage.value = 1
  fetchProducts()
}

// 搜索
const handleSearch = () => {
  currentPage.value = 1
  // 搜索时清除分类和标签筛选，避免结果混乱
  selectedCategory.value = 0
  selectedTagIds.value = []
  fetchProducts()
}

// 空结果页返回完整商品列表，保留用户选择的排序和每页条数。
const showAllProducts = () => {
  searchKeyword.value = ''
  handleSearch()
}

// 清空搜索
const handleClearSearch = () => {
  searchKeyword.value = ''
  currentPage.value = 1
  fetchProducts()
}

// 加入购物车
const addToCart = async (product) => {
  // 检查登录状态
  const userInfo = localStorage.getItem('userInfo')
  if (!userInfo) {
    ElMessage.warning('您尚未登录，请先登录')
    router.push('/login')
    return
  }
  
  const user = JSON.parse(userInfo)
  
  try {
    await addToCartApi({
      userId: user.id,
      productId: product.id,
      productName: product.name,
      productImage: getImageUrl(product.mainImage),
      productSpec: '500g',
      price: product.price,
      quantity: 1
    })
    
    // 触发购物车更新事件
    window.dispatchEvent(new Event('cartUpdated'))
    
    ElMessage.success(`已将 ${product.name} 加入购物车`)
  } catch (error) {
    console.error('添加到购物车失败:', error)
  }
}

// 加载分类列表
const loadCategories = async () => {
  try {
    const res = await getCategoryList()
    if (res.data && res.data.length > 0) {
      res.data.forEach(cat => {
        categories.push(cat)
      })
    }
  } catch (error) {
    console.error('加载分类失败:', error)
  }
}

// 初始化
onMounted(async () => {
  restoreComparison(route.query.compare)
  // 加载分类
  await loadCategories()
  
  // 从URL参数读取分类ID
  const categoryId = route.query.categoryId
  if (categoryId) {
    selectedCategory.value = parseInt(categoryId)
  }
  
  fetchProducts()
  try {
    const res = await getAllTags()
    tagList.value = res.data || []
  } catch (e) {}
})
</script>

<style scoped>
.product-list-container {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f7f8fc;
}

.main-content {
  display: flex;
  flex: 1;
  padding: 24px 32px;
  max-width: 1400px;
  margin: 0 auto;
  width: 100%;
  box-sizing: border-box;
}

.sidebar {
  margin-right: 20px;
}

.category-card {
  border-radius: 16px;
  border: none;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06);
  overflow: hidden;
}

.tag-card {
  border-radius: 16px;
  border: none;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06);
  overflow: hidden;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tag-item {
  border-radius: 20px;
  font-size: 12px;
  transition: all 0.2s;
  user-select: none;
}

.tag-item:hover {
  opacity: 0.85;
  transform: translateY(-1px);
}

.category-header {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
  color: #1a2744;
  font-size: 15px;
}

.category-menu {
  border: none;
}

.category-menu :deep(.el-menu-item) {
  border-radius: 10px;
  margin: 4px 6px;
  width: calc(100% - 12px);
  transition: all 0.25s ease;
  font-size: 14px;
}

.category-icon {
  font-size: 17px;
  margin-right: 8px;
}

.category-menu :deep(.el-menu-item:hover) {
  background: linear-gradient(135deg, rgba(64,158,255,0.1), rgba(118,75,162,0.08));
  color: #409eff;
}

.category-menu :deep(.el-menu-item.is-active) {
  background: linear-gradient(135deg, #409eff 0%, #764ba2 100%);
  color: #fff;
  box-shadow: 0 4px 12px rgba(64,158,255,0.3);
}

.product-main {
  min-width: 0;
  padding: 0;
  background: transparent;
}

.toolbar {
  border-radius: 16px;
  border: none;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.06);
}

.search-input { width: 100%; }
.sort-products { text-align: right; }
.query-tag { margin-top: 8px; max-width: 100%; }
.query-tag :deep(.el-tag__content) { overflow: hidden; text-overflow: ellipsis; }
.product-grid { margin-top: 20px; }
.product-grid > .el-col { padding: 0 7px; min-width: 0; }
.product-card :deep(.el-card__body) { padding: 0; }
.product-unit { color: #475569; font-size: 13px; margin-bottom: 10px; overflow-wrap: anywhere; }

.tag-filter-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px dashed #e4e7ed;
}

.tag-filter-label {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: #606266;
  font-weight: 500;
  white-space: nowrap;
}

.tag-filter-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex: 1;
}

.tag-filter-item {
  cursor: pointer;
  border-radius: 16px;
  font-size: 12px;
  padding: 4px 12px;
  transition: all 0.2s;
  user-select: none;
}

.tag-filter-item:hover {
  opacity: 0.85;
  transform: translateY(-1px);
}

.tag-filter-item.tag-active {
  font-weight: 500;
}

.tag-filter-item.tag-clear {
  background: #f5f7fa;
  color: #909399;
  border-color: #dcdfe6;
}

.tag-filter-item.tag-clear:hover {
  background: #f56c6c;
  color: #fff;
  border-color: #f56c6c;
}

.product-card {
  cursor: pointer;
  margin-bottom: 20px;
  border-radius: 16px;
  border: 1px solid #f0f2f5;
  overflow: hidden;
  transition: all 0.3s ease;
  box-shadow: 0 2px 12px rgba(0,0,0,0.04);
}

.product-card:hover {
  transform: translateY(-6px);
  box-shadow: 0 16px 40px rgba(64, 158, 255, 0.14);
  border-color: rgba(64,158,255,0.2);
}

.product-image-wrapper {
  position: relative;
  overflow: hidden;
}

.product-image {
  width: 100%;
  height: 185px;
  object-fit: cover;
  transition: transform 0.4s ease;
}

.product-card:hover .product-image {
  transform: scale(1.08);
}

.product-hover-btn {
  position: absolute;
  inset: 0;
  background: rgba(0,0,0,0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.3s;
}

.product-card:hover .product-hover-btn {
  opacity: 1;
}

.product-badge {
  position: absolute;
  top: 10px;
  left: 10px;
  background: linear-gradient(135deg, #f56c6c 0%, #e6a23c 100%);
  color: #fff;
  padding: 4px 10px;
  border-radius: 20px;
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 4px;
  font-weight: 500;
}

.product-info {
  padding: 14px 16px;
}

.product-info h3 {
  font-size: 15px;
  margin-bottom: 6px;
  color: #1a2744;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.product-info .desc {
  font-size: 12px;
  color: #909399;
  margin-bottom: 10px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.price-row {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 8px;
}

.current-price {
  display: flex;
  align-items: baseline;
}

.price-symbol {
  color: #f56c6c;
  font-size: 13px;
  margin-right: 1px;
  font-weight: 600;
}

.price {
  color: #f56c6c;
  font-size: 22px;
  font-weight: 700;
}

.original-price {
  color: #c0c4cc;
  font-size: 13px;
  text-decoration: line-through;
}

.sales-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  color: #606b79;
  font-size: 12px;
}

.compare-action { margin-left: auto; }

.compare-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 16px;
  padding: 14px 18px;
  background: #fff;
  border: 1px solid #d5e8ff;
  border-radius: 12px;
  color: #25446e;
}

.compare-bar :deep(.el-tag__content) {
  max-width: 12em;
  overflow: hidden;
  text-overflow: ellipsis;
}

.compare-note { margin: 0 0 14px; color: #606266; }
.compare-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  font-size: 13px;
  color: #526179;
  margin: 10px 0;
}
.compare-scroll { overflow-x: auto; max-height: 60vh; }
.compare-table th[scope="row"] { position: sticky; left: 0; z-index: 1; }
.compare-table thead th { position: sticky; top: 0; z-index: 2; }
.compare-table thead th:first-child { left: 0; z-index: 3; }
.compare-table { border-collapse: collapse; width: 100%; }
.compare-table th, .compare-table td {
  border: 1px solid #e4e7ed;
  padding: 12px;
  text-align: left;
  overflow-wrap: anywhere;
}
.compare-table th { background: #f5f8fc; white-space: nowrap; }
.compare-table th[scope="col"]:not(:first-child) {
  min-width: 140px;
  white-space: normal;
}
.compare-table a { color: #245caa; }
.compare-table :deep(.el-tag) { margin-top: 4px; display: flex; width: fit-content; }

.pagination {
  margin-top: 18px;
  flex-wrap: wrap;
  row-gap: 12px;
  justify-content: center;
}

@media (max-width: 1000px) {
  .main-content { flex-direction: column; padding: 16px; }
  .sidebar { width: 100%; margin: 0 0 12px; }
  .category-card :deep(.el-card__header) { display: none; }
  .category-card :deep(.el-card__body) { padding: 8px; }
  .category-menu { display: flex; overflow-x: auto; border: 0; }
  .category-menu :deep(.el-menu-item) {
    flex: none;
    width: auto;
    margin: 0 4px;
    height: 40px;
    line-height: 40px;
    padding: 0 12px;
  }
}
@media (max-width: 767px) {
  .main-content { padding: 12px; }
  .product-grid > .el-col { padding: 0; }
  .sort-products { text-align: left; margin-top: 12px; }
  .toolbar :deep(.el-card__body) { padding: 14px; }
  .tag-filter-bar { align-items: flex-start; flex-direction: column; }
  .compare-bar { gap: 8px; padding: 12px; }
  .compare-table th, .compare-table td { padding: 10px 8px; }
  .compare-table th[scope="col"]:not(:first-child) { min-width: 128px; }
  .pagination :deep(.el-pagination__jump) { margin-left: 0; }
  .pagination :deep(.el-pager li) { min-width: 26px; margin: 0 2px; }
  .product-info h3 { white-space: normal; overflow-wrap: anywhere; }
}
@media (min-width: 560px) and (max-width: 767px) {
  .product-grid > .el-col { flex-basis: 50%; max-width: 50%; padding: 0 6px; }
}
</style>
