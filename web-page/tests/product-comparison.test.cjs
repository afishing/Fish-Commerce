const fs = require('node:fs')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const test = require('node:test')

function setup() {
  const file = fs.readFileSync(__dirname + '/../src/views/ProductList.vue','utf8')
  const script = file.split('<script setup>')[1].split('</script>')[0].replace(/^import .+$/gm, '')
  const requests = [], errors = [], details = []
  const ctx = {
    requests, errors, details, URL, window: { location: { origin: 'https://shop.test' } },
    getProductDetail: id=>new Promise((resolve,reject)=>details.push({id,resolve,reject})),
    ref: value => ({value}), reactive: value=>value,
    useRouter:()=>({resolve:({query})=>({href:'/products?'+new URLSearchParams(query)}),replace:()=>{}}), useRoute:()=>({query:{}}), onMounted:()=>{}, onUnmounted:fn=>ctx.dispose=fn,
    getProductList: params=>new Promise((resolve,reject) => requests.push({ params, resolve, reject })),
    ElMessage:{error:m=>errors.push(m), warning:m=>errors.push(m)}, console:{error(){}}
  }
  vm.createContext(ctx)
  const result = vm.runInContext(script + '\n;({compared,compareOpen,toggleComparison,isCompared,isLowestPrice,clearComparison,comparisonPrice,fetchProducts, loading, loadFailed, products, total, selectedTagIds, searchKeyword, selectedCategory, currentPage, reset:()=>'+
    file.match(/<el-empty v-else description="暂无商品">[\s\S]*?@click="([^"]+)"/)[1].replace(/^(\w+)$/,'$1()')+'})', ctx)
  const extras = vm.runInContext('({pricePerKg, isLowestPerKg, restoreComparison, comparisonLink, comparisonIds})', ctx)
  return Object.assign(result, ctx, extras)
}

const page = id => ({data:{data:[{id}],total:id+10}})

test('four items max, id-based removal, dialog closes below two, clear works', () => {
  const s = setup()
  for(let id=1; id<=5;id++) s.toggleComparison({id})
  assert.equal(s.compared.value.length,4)
  assert.equal(s.errors.length,1)
  s.compareOpen.value=true
  for (const id of [1,2]) s.toggleComparison({id})
  assert.equal(s.isCompared({id:1}),false)
  assert.equal(s.compareOpen.value,true)
  s.toggleComparison({id:3})
  assert.equal(s.compareOpen.value,false)
  s.clearComparison()
  assert.equal(s.compared.value.length,0)
})

test('numeric prices, missing values, ties and valid zero', () => {
  const s=setup()
  const list = [{id:1,price:'120'}, {id:2,price:'9.0'}, {id:3,price:null}, {id:4,price:9}]
  list.forEach(s.toggleComparison)
  assert.deepEqual(list.map(s.isLowestPrice),[false,true,false,true])
  list[0].price=0
  assert.deepEqual(list.map(s.isLowestPrice),[true,false,false,false])
  for(const price of ['', ' ', null, -1, NaN, 'xx']) assert.equal(s.comparisonPrice({price}),null)
})

test('selections survive page changes and update from fresh data', async () => {
  const s=setup()
  s.toggleComparison({id:1,price:10})
  s.toggleComparison({id:8,price:25})
  s.currentPage.value=2
  const req=s.fetchProducts()
  s.requests[0].resolve({data:{data:[{id:1,price:20},{id:4,price:30}],total:2}})
  await req
  assert.deepEqual(Array.from(s.compared.value,i=>i.price),[20,25])
})

test('slow response cannot replace newer rows or total', async () => {
  const s = setup()
  const one = s.fetchProducts()
  s.selectedCategory.value = 42
  const two = s.fetchProducts()
  s.requests[1].resolve(page(2))
  await two
  s.requests[0].resolve(page(1))
  await one
  assert.equal(s.products[0].id,2)
  assert.equal(s.total.value,12)
})
test('a stale response cannot dismiss the active loading state', async () => {
  const s = setup()
  const one = s.fetchProducts(), two = s.fetchProducts()
  s.requests[0].resolve(page(1))
  await one
  assert.equal(s.loading.value,true)
  s.requests[1].resolve(page(2))
  await two
  assert.equal(s.loading.value,false)
})
test('a failed latest request clears the prior filter results', async () => {
  const s = setup()
  const one = s.fetchProducts()
  s.requests[0].resolve(page(1))
  await one
  const two = s.fetchProducts()
  s.requests[1].reject(Error('offline'))
  await two
  assert.equal(s.products.length,0)
  assert.equal(s.total.value,0)
  assert.equal(s.loading.value,false)
  assert.equal(s.loadFailed.value,true)
  const retry = s.fetchProducts()
  s.requests[2].resolve(page(2))
  await retry
  assert.equal(s.loadFailed.value,false)
  assert.equal(s.products[0].id,2)
})
test('a late failure cannot clear the newer result', async () => {
  const s = setup()
  const one = s.fetchProducts(), two = s.fetchProducts()
  s.requests[1].resolve(page(2))
  await two
  s.requests[0].reject(Error('offline'))
  await one
  assert.equal(s.loadFailed.value,false)
  assert.equal(s.products[0].id,2)
})
test('view-all action clears the search, category, tags and pagination', async () => {
  const s = setup()
  s.searchKeyword.value='鲤鱼'
  s.selectedTagIds.value=[5]
  s.currentPage.value=8
  s.selectedCategory.value=8
  s.reset()
  const {params} = s.requests[0]
  for(const key of ['keyword','categoryId','tagIds']) assert.equal(params[key],undefined)
  assert.equal(params.page,1)
  s.requests[0].resolve(page(1))
})

test('per-kg price uses an explicit net weight and accepts the catalog units', () => {
  const s = setup()
  for (const weight of ['500g/份', '0.5公斤', '500 克/盒', '0.5 KG', '0.5千克', '500g／袋']) {
    assert.equal(s.pricePerKg({price:'12.50',weight}),25)
  }
  assert.equal(s.pricePerKg({price:1,weight:'300g'}),3.33)
  assert.equal(s.pricePerKg({price:0,weight:'1kg'}),0)
  for(const weight of ['0g','500g*2','500~600g','约500g','100ml','1斤','500g/2袋','','500','-1kg',null]){
    assert.equal(s.pricePerKg({price:25,weight}),null)
  }
  for(const price of [null,'',' ',false,'invalid',-1,Infinity]){
    assert.equal(s.pricePerKg({price,weight:'1kg'}),null)
  }
})

test('lowest unit price is distinct from lowest ticket price and needs two comparable items', () => {
  const s = setup()
  const items = [{id:1,price:12,weight:'500g'},{id:2,price:20,weight:'1kg'},{id:3,price:15,weight:'约800克'}]
  s.toggleComparison(items[0])
  assert.equal(s.isLowestPerKg(items[0]),false)
  s.toggleComparison(items[1])
  s.toggleComparison(items[2])
  assert.deepEqual(items.map(s.isLowestPrice),[true,false,false])
  assert.deepEqual(items.map(s.isLowestPerKg),[false,true,false])
})

test('comparison links contain two to four unique and valid product IDs only', () => {
  const s = setup()
  s.toggleComparison({id:9,name:'private search'})
  s.toggleComparison({id:2,price:99})
  assert.equal(s.comparisonLink(),'https://shop.test/products?compare=9%2C2')
  assert.deepEqual(Array.from(s.comparisonIds('9,2,9')),['9','2'])
  for(const query of [[],null,123,'0,7','-2,3','3,3','1,,2','3','2,../../../orders','1,2,3,4,5','9007199254740992,1']){
    assert.deepEqual(Array.from(s.comparisonIds(query)),[])
  }
})

test('restoring a link fetches current details in order without substituting other products', async () => {
  const s = setup()
  const restoring = s.restoreComparison('2,4,9,10')
  s.details[2].resolve({data:{id:9,name:'nine'}})
  s.details[0].resolve({data:{id:2,name:'two'}})
  s.details[1].reject(new Error('unavailable'))
  s.details[3].resolve({data:{id:11,name:'wrong'}})
  await restoring
  assert.deepEqual(Array.from(s.compared.value,item=>item.id),[2,9])
  assert.equal(s.compareOpen.value,true)
  assert.equal(s.errors.length,1)
})

test('manual selections take precedence over a pending shared link', async () => {
  const s=setup()
  const pending=s.restoreComparison('10,22')
  s.toggleComparison({id:42})
  for(const {resolve,id} of s.details)resolve({data:{id:Number(id)}})
  await pending
  assert.deepEqual(Array.from(s.compared.value,x=>x.id),[42])
  assert.equal(s.compareOpen.value,false)
})
