<script setup lang="ts">
import { reactive, ref } from 'vue'
import Field from '../../components/Field.vue'
import { api } from '../../services/request'
import type { Page } from '../../services/contracts'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { query, useQuery } from '../hr/shared'
import InventoryPicker from './InventoryPicker.vue'

type Position = {id:number;name:string;code:string;category_name:string|null;unit:string;stock:number;reorder_level:number}
type StockReport=Page<Position>&{summary:{item_count:number;out_count:number;reorder_count:number;adequate_count:number}}
const fields=reactive({q:'',status:'active',stock_state:'',category_id:null as number|null})
const applied=ref({...fields}), page=ref(1)
const report=useQuery(signal=>api<StockReport>(query('/api/v1/inventory/reports/stock',
  {...applied.value,page:page.value,per_page:25}),'GET',undefined,{signal}))
function filter(){ applied.value={...fields,q:fields.q.trim()};page.value=1;void report.load() }
function move(next:number){ page.value=next;void report.load() }
</script>

<template>
  <section class="panel hr-card hr-stack" aria-labelledby="inventory-stock-report">
    <h2 id="inventory-stock-report">Stock position report</h2>
    <p class="hr-muted">Balances come from posted receipts, issues and reversals. Summary counts are item types, not a combined quantity across different units.</p>
    <form class="hr-stack" @submit.prevent="filter">
      <div class="hr-grid">
        <Field label="Item name or code" for-id="inventory-report-q"><input id="inventory-report-q" v-model="fields.q" maxlength="160" /></Field>
        <Field label="Item status" for-id="inventory-report-status">
          <select id="inventory-report-status" v-model="fields.status"><option value="active">Active items</option><option value="inactive">Inactive items</option></select>
        </Field>
        <Field label="Stock condition" for-id="inventory-report-state">
          <select id="inventory-report-state" v-model="fields.stock_state"><option value="">All stock conditions</option><option value="out">Out of stock</option><option value="reorder">Positive, at or below reorder level</option><option value="adequate">Above reorder level</option></select>
        </Field>
      </div>
      <InventoryPicker id="inventory-report-category" v-model="fields.category_id" kind="category" label="Filter by category" />
      <div><button type="submit" class="btn btn-primary" :disabled="report.loading.value">Apply report filters</button></div>
    </form>
    <div v-if="report.value.value" class="hr-row" aria-label="Stock item-type counts">
      <span>Item types: {{report.value.value.summary.item_count}}</span>
      <span>Out: {{report.value.value.summary.out_count}}</span>
      <span>Reorder: {{report.value.value.summary.reorder_count}}</span>
      <span>Adequate: {{report.value.value.summary.adequate_count}}</span>
    </div>
    <RecordState :loading="report.loading.value" :error="report.error.value" :empty="!report.value.value?.data.length" @retry="report.load">
      <div class="hr-scroll" tabindex="0" role="region" aria-label="Stock position report records">
        <table class="hr-table">
          <thead><tr><th scope="col">Item</th><th scope="col">Category</th><th scope="col">On hand</th><th scope="col">Reorder level</th></tr></thead>
          <tbody><tr v-for="row in report.value.value?.data" :key="row.id">
            <th scope="row">{{row.name}} <span class="hr-muted">{{row.code}}</span></th><td>{{row.category_name||'Uncategorized'}}</td>
            <td>{{row.stock}} {{row.unit}}</td><td>{{row.reorder_level}} {{row.unit}}</td>
          </tr></tbody>
        </table>
      </div>
    </RecordState>
    <RecordPages :meta="report.value.value?.meta" :busy="report.loading.value" @move="move" />
  </section>
</template>
