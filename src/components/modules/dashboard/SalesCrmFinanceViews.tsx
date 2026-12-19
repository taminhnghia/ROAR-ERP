import React, { useMemo } from 'react';
import {
  AreaLineChart,
  BarChart,
  ChartCard,
  FunnelChart,
  GaugeDialChart,
  KpiCard,
  LeaderboardTable,
  PieDonutChart,
  TreemapGrid,
} from './DashboardCharts';
import {
  DashboardLiveInput,
  formatMoneyCompact,
  groupByMonth,
  isInPeriod,
  parseRecordDateMs,
} from './dashboardTypes';
import { formatNumber } from '../../../utils/format';

export const SalesCrmFinanceViews: React.FC<{
  dashboardId: string;
  ctx: DashboardLiveInput;
}> = ({ dashboardId, ctx }) => {
  const fMoney = (v: number) => formatMoneyCompact(v, ctx.compactNumbers);
  const jump = ctx.onNavigateModule;

  // Date-filtered real records
  const periodSalesOrders = useMemo(
    () =>
      ctx.salesOrders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          isInPeriod(o.orderDate || o.createdAt, ctx.period, ctx.periodOffset)
      ),
    [ctx.salesOrders, ctx.period, ctx.periodOffset]
  );

  const quotations = useMemo(
    () =>
      periodSalesOrders.filter(
        (o) => o.status === 'quotation' || o.status === 'sent'
      ),
    [periodSalesOrders]
  );

  const confirmedOrders = useMemo(
    () =>
      periodSalesOrders.filter(
        (o) => o.status !== 'quotation' && o.status !== 'sent'
      ),
    [periodSalesOrders]
  );

  const periodInvoices = useMemo(
    () =>
      ctx.invoices.filter(
        (i) =>
          i.status !== 'cancelled' &&
          isInPeriod(i.invoiceDate || i.createdAt, ctx.period, ctx.periodOffset)
      ),
    [ctx.invoices, ctx.period, ctx.periodOffset]
  );

  const periodJournals = useMemo(
    () =>
      ctx.journalEntries.filter((j) =>
        isInPeriod(j.date || j.createdAt, ctx.period, ctx.periodOffset)
      ),
    [ctx.journalEntries, ctx.period, ctx.periodOffset]
  );

  const periodLeads = useMemo(
    () =>
      ctx.crmLeads.filter((l) =>
        isInPeriod(l.expectedClosing || l.createdAt, ctx.period, ctx.periodOffset)
      ),
    [ctx.crmLeads, ctx.period, ctx.periodOffset]
  );

  // Real product sales aggregation from confirmedOrders
  const productAgg = useMemo(() => {
    const map = new Map<
      string,
      { id: string; sku: string; name: string; category: string; units: number; revenue: number; margin: number }
    >();
    confirmedOrders.forEach((o) => {
      (o.items || []).forEach((item) => {
        const prod = ctx.products.find((p) => p.id === item.productId || p.name === item.productName);
        const cat = prod?.category || 'Khác';
        const cost = (prod?.costPrice ?? 0) * item.qty;
        const rev = item.subtotal || item.qty * item.unitPrice;
        const key = prod?.id || item.productName;
        const cur = map.get(key) || {
          id: key,
          sku: prod?.sku || item.productName,
          name: item.productName,
          category: cat,
          units: 0,
          revenue: 0,
          margin: 0,
        };
        cur.units += item.qty;
        cur.revenue += rev;
        cur.margin += prod ? Math.max(0, rev - cost) : 0;
        map.set(key, cur);
      });
    });
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [confirmedOrders, ctx.products]);

  const categoryAgg = useMemo(() => {
    const map = new Map<string, number>();
    productAgg.forEach((p) => {
      map.set(p.category, (map.get(p.category) || 0) + p.revenue);
    });
    const palette = ['#93C5FD', '#A5B4FC', '#8CE99A', '#FFA8A8', '#FDE047'];
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, weight], idx) => ({
        label,
        weight,
        valueLabel: fMoney(weight),
        color: palette[idx % palette.length],
      }));
  }, [productAgg, ctx.compactNumbers]);

  // ---------------- BÁN HÀNG ----------------
  if (dashboardId === 'sales_main') {
    const totalRev = confirmedOrders.reduce((s, o) => s + (o.totalAmount || 0), 0);
    const avgOrder = confirmedOrders.length ? totalRev / confirmedOrders.length : 0;

    const custMap = new Map<string, { orders: number; revenue: number }>();
    confirmedOrders.forEach((o) => {
      const c = custMap.get(o.customerName) || { orders: 0, revenue: 0 };
      c.orders += 1;
      c.revenue += o.totalAmount || 0;
      custMap.set(o.customerName, c);
    });
    const topCustomers = Array.from(custMap.entries())
      .map(([name, v]) => ({
        name,
        orders: v.orders,
        revenueRaw: v.revenue,
        revenue: fMoney(v.revenue),
      }))
      .sort((a, b) => b.revenueRaw - a.revenueRaw);

    const teamMap = new Map<string, { orders: number; revenue: number }>();
    const spMap = new Map<string, { orders: number; revenue: number }>();
    const tplMap = new Map<string, { orders: number; revenue: number }>();
    confirmedOrders.forEach((o) => {
      const tName = o.teamName || 'Chưa phân đội';
      const t = teamMap.get(tName) || { orders: 0, revenue: 0 };
      t.orders += 1;
      t.revenue += o.totalAmount || 0;
      teamMap.set(tName, t);

      const spName = o.salespersonName || 'Chưa phân công';
      const sp = spMap.get(spName) || { orders: 0, revenue: 0 };
      sp.orders += 1;
      sp.revenue += o.totalAmount || 0;
      spMap.set(spName, sp);

      const tpl = o.templateName || 'Đơn bán trực tiếp';
      const tp = tplMap.get(tpl) || { orders: 0, revenue: 0 };
      tp.orders += 1;
      tp.revenue += o.totalAmount || 0;
      tplMap.set(tpl, tp);
    });

    const leadSourceMap = new Map<string, { count: number; rev: number }>();
    periodLeads.forEach((l) => {
      const src = l.source || 'Trực tiếp';
      const cur = leadSourceMap.get(src) || { count: 0, rev: 0 };
      cur.count += 1;
      cur.rev += l.expectedRevenue || 0;
      leadSourceMap.set(src, cur);
    });

    const monthlyTrend = groupByMonth(
      confirmedOrders,
      (o) => o.orderDate || o.createdAt,
      (o) => o.totalAmount || 0
    );

    const topCustTreemap = topCustomers.slice(0, 5).map((c, idx) => ({
      label: c.name,
      valueLabel: c.revenue,
      weight: c.revenueRaw,
      color: ['#93C5FD', '#A5B4FC', '#8CE99A', '#FFA8A8', '#74C0FC'][idx % 5],
    }));

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard
            title="Báo giá mở (Quotations)"
            value={formatNumber(quotations.length)}
            subtitle="Nhấp đơn để mở Bán hàng"
          />
          <KpiCard
            title="Đơn hàng xác nhận (Orders)"
            value={formatNumber(confirmedOrders.length)}
            subtitle={`${periodSalesOrders.length} tổng chứng từ bán`}
          />
          <KpiCard
            title="Tổng doanh thu thực tế"
            value={fMoney(totalRev)}
            subtitle="Tổng giá trị đơn đã xác nhận"
          />
          <KpiCard
            title="Giá trị trung bình / đơn"
            value={fMoney(avgOrder)}
            subtitle="Trung bình cộng theo kỳ"
          />
        </div>

        <ChartCard title="Doanh thu đơn bán theo tháng (Số liệu thực)">
          <AreaLineChart
            data={monthlyTrend}
            yLabel="Doanh thu"
            legend1="Doanh thu thực tế"
            formatVal={(v) => fMoney(v)}
          />
        </ChartCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Cơ cấu doanh thu theo danh mục sản phẩm">
            {categoryAgg.length === 0 ? (
              <p className="text-xs text-slate-400 py-16 text-center">
                Chưa có đơn hàng xác nhận để phân tích danh mục
              </p>
            ) : (
              <TreemapGrid blocks={categoryAgg} />
            )}
          </ChartCard>
          <LeaderboardTable
            title="Top Sản phẩm bán chạy (Nhấp để xem tồn kho)"
            barKey="revenueRaw"
            onRowClick={(r) => jump('inventory', 'products', String(r.sku || r.name))}
            columns={[
              { key: 'name', label: 'Sản phẩm' },
              { key: 'units', label: 'SL', align: 'right' },
              { key: 'revenue', label: 'Doanh thu', align: 'right' },
            ]}
            rows={productAgg.slice(0, 10).map((p) => ({
              sku: p.sku,
              name: p.name,
              units: p.units,
              revenueRaw: p.revenue,
              revenue: fMoney(p.revenue),
            }))}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <LeaderboardTable
            title="Top Khách hàng (Nhấp để xem đơn hàng)"
            barKey="revenueRaw"
            onRowClick={(r) => jump('sales', 'orders', String(r.name))}
            columns={[
              { key: 'name', label: 'Khách hàng' },
              { key: 'orders', label: 'Số đơn', align: 'right' },
              { key: 'revenue', label: 'Doanh thu', align: 'right' },
            ]}
            rows={topCustomers.slice(0, 10)}
          />
          <ChartCard title="Tỷ trọng doanh thu theo khách hàng">
            {topCustTreemap.length === 0 ? (
              <p className="text-xs text-slate-400 py-16 text-center">
                Chưa có dữ liệu khách hàng trong kỳ
              </p>
            ) : (
              <TreemapGrid blocks={topCustTreemap} />
            )}
          </ChartCard>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <LeaderboardTable
            title="Doanh thu theo Đội ngũ bán hàng"
            barKey="revenueRaw"
            onRowClick={() => jump('crm', 'config_teams')}
            columns={[
              { key: 'name', label: 'Đội ngũ' },
              { key: 'orders', label: 'Đơn', align: 'right' },
              { key: 'revenue', label: 'Doanh thu', align: 'right' },
            ]}
            rows={Array.from(teamMap.entries())
              .map(([name, v]) => ({
                name,
                orders: v.orders,
                revenueRaw: v.revenue,
                revenue: fMoney(v.revenue),
              }))
              .sort((a, b) => b.revenueRaw - a.revenueRaw)}
          />
          <LeaderboardTable
            title="Doanh thu theo Chuyên viên kinh doanh"
            barKey="revenueRaw"
            onRowClick={(r) => jump('sales', 'orders', String(r.name))}
            columns={[
              { key: 'name', label: 'Chuyên viên' },
              { key: 'orders', label: 'Đơn', align: 'right' },
              { key: 'revenue', label: 'Doanh thu', align: 'right' },
            ]}
            rows={Array.from(spMap.entries())
              .map(([name, v]) => ({
                name,
                orders: v.orders,
                revenueRaw: v.revenue,
                revenue: fMoney(v.revenue),
              }))
              .sort((a, b) => b.revenueRaw - a.revenueRaw)}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <LeaderboardTable
            title="Nguồn cơ hội CRM (Sources)"
            barKey="count"
            onRowClick={(r) => jump('crm', 'my_pipeline', String(r.source))}
            columns={[
              { key: 'source', label: 'Nguồn CRM' },
              { key: 'count', label: 'Cơ hội', align: 'right' },
              { key: 'revenue', label: 'Doanh thu dự kiến', align: 'right' },
            ]}
            rows={Array.from(leadSourceMap.entries()).map(([source, v]) => ({
              source,
              count: v.count,
              revenue: fMoney(v.rev),
            }))}
          />
          <LeaderboardTable
            title="Phân loại theo Mẫu báo giá / Kênh đơn"
            barKey="orders"
            onRowClick={() => jump('sales', 'orders')}
            columns={[
              { key: 'medium', label: 'Mẫu / Kênh' },
              { key: 'orders', label: 'Số đơn', align: 'right' },
              { key: 'revenue', label: 'Doanh thu', align: 'right' },
            ]}
            rows={Array.from(tplMap.entries()).map(([medium, v]) => ({
              medium,
              orders: v.orders,
              revenue: fMoney(v.revenue),
            }))}
          />
        </div>
      </div>
    );
  }

  if (dashboardId === 'sales_products') {
    const best = productAgg[0];
    const bestCat = categoryAgg[0];
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <KpiCard
            title="Sản phẩm bán chạy nhất"
            value={best ? best.name : 'Chưa có đơn bán'}
            subtitle={best ? `${best.units} đã bán · ${fMoney(best.revenue)}` : 'Tổng hợp từ đơn bán xác nhận'}
          />
          <KpiCard
            title="Danh mục dẫn đầu"
            value={bestCat ? bestCat.label : 'Chưa có dữ liệu'}
            subtitle={bestCat ? `Doanh thu ${bestCat.valueLabel}` : 'Liên kết danh mục sản phẩm'}
          />
        </div>

        <ChartCard title="Doanh thu thực tế theo sản phẩm">
          <BarChart
            rotateLabels
            data={productAgg.slice(0, 14).map((p) => ({
              label: p.name,
              value: p.revenue,
            }))}
            legend1="Doanh thu"
            formatVal={(v) => fMoney(v)}
          />
        </ChartCard>

        <ChartCard title="Số lượng đã bán theo sản phẩm">
          <BarChart
            rotateLabels
            data={[...productAgg]
              .sort((a, b) => b.units - a.units)
              .slice(0, 14)
              .map((p) => ({
                label: p.name,
                value: p.units,
              }))}
            legend1="Số lượng bán"
          />
        </ChartCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <LeaderboardTable
            title="Bảng xếp hạng Sản phẩm (Nhấp để mở Kho hàng)"
            barKey="units"
            onRowClick={(r) => jump('inventory', 'products', String(r.sku || r.name))}
            columns={[
              { key: 'name', label: 'Sản phẩm' },
              { key: 'units', label: 'Đã bán', align: 'right' },
              { key: 'revenue', label: 'Doanh thu', align: 'right' },
            ]}
            rows={productAgg.map((p) => ({
              sku: p.sku,
              name: p.name,
              units: p.units,
              revenue: fMoney(p.revenue),
            }))}
          />
          <ChartCard title="Doanh thu theo nhóm danh mục">
            {categoryAgg.length === 0 ? (
              <p className="text-xs text-slate-400 py-16 text-center">
                Chưa có đơn hàng xác nhận trong kỳ
              </p>
            ) : (
              <TreemapGrid blocks={categoryAgg} />
            )}
          </ChartCard>
        </div>
      </div>
    );
  }

  if (
    dashboardId === 'sales_pos' ||
    dashboardId === 'sales_pos_restaurant' ||
    dashboardId === 'sales_rental'
  ) {
    const keyword =
      dashboardId === 'sales_rental'
        ? /thuê|rental/i
        : /pos|quầy|nhà hàng|restaurant/i;
    const channelOrders = confirmedOrders.filter(
      (o) =>
        keyword.test(o.teamName || '') ||
        keyword.test(o.templateName || '') ||
        keyword.test(o.notes || '')
    );
    const totalRev = channelOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalUntaxed = channelOrders.reduce((s, o) => s + o.subtotal, 0);
    const avg = channelOrders.length ? totalRev / channelOrders.length : 0;

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <KpiCard
            title="Chứng từ trong kênh"
            value={formatNumber(channelOrders.length)}
            subtitle={
              channelOrders.length === 0
                ? 'Lọc theo đội ngũ/mẫu POS hoặc Cho thuê'
                : 'Đơn hàng thực tế khớp kênh'
            }
          />
          <KpiCard title="Tổng doanh thu" value={fMoney(totalRev)} subtitle={`Chưa thuế: ${fMoney(totalUntaxed)}`} />
          <KpiCard title="Trung bình / Đơn" value={fMoney(avg)} />
        </div>
        <ChartCard title="Xu hướng doanh thu thực tế theo tháng">
          <AreaLineChart
            data={groupByMonth(
              channelOrders,
              (o) => o.orderDate || o.createdAt,
              (o) => o.totalAmount || 0
            )}
            legend1="Doanh thu"
            formatVal={(v) => fMoney(v)}
          />
        </ChartCard>
        <LeaderboardTable
          title="Danh sách đơn hàng thuộc kênh (Nhấp để mở chứng từ)"
          barKey="totalNum"
          onRowClick={(r) => jump('sales', 'orders', String(r.orderNumber))}
          columns={[
            { key: 'orderNumber', label: 'Số đơn' },
            { key: 'date', label: 'Ngày' },
            { key: 'customer', label: 'Khách hàng' },
            { key: 'team', label: 'Đội / Kênh' },
            { key: 'total', label: 'Tổng tiền', align: 'right' },
          ]}
          rows={channelOrders.map((o) => ({
            orderNumber: o.orderNumber,
            date: o.orderDate,
            customer: o.customerName,
            team: o.teamName || o.templateName || '—',
            totalNum: o.totalAmount,
            total: fMoney(o.totalAmount),
          }))}
        />
      </div>
    );
  }

  // ---------------- GÓI ĐĂNG KÝ ----------------
  if (
    dashboardId === 'sub_overview' ||
    dashboardId === 'sub_mrr' ||
    dashboardId === 'sub_retention' ||
    dashboardId === 'sub_salesperson'
  ) {
    const subOrders = periodSalesOrders.filter((o) =>
      /gói|đăng ký|sub|định kỳ|tháng|năm/i.test(
        `${o.templateName || ''} ${o.notes || ''} ${o.items.map((i) => i.productName).join(' ')}`
      )
    );
    const subConfirmed = subOrders.filter((o) => o.status !== 'quotation' && o.status !== 'sent');
    const subQuotes = subOrders.filter((o) => o.status === 'quotation' || o.status === 'sent');
    const subRev = subConfirmed.reduce((s, o) => s + o.totalAmount, 0);

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Hợp đồng gói đăng ký" value={formatNumber(subConfirmed.length)} subtitle="Từ đơn bán có chu kỳ / gói" />
          <KpiCard title="Báo giá gói mở" value={formatNumber(subQuotes.length)} />
          <KpiCard title="Tổng doanh thu gói" value={fMoney(subRev)} />
          <KpiCard
            title="Mẫu báo giá gói khả dụng"
            value={formatNumber(ctx.salesQuotationTemplates.length)}
          />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Doanh thu gói đăng ký theo tháng">
            <AreaLineChart
              data={groupByMonth(
                subConfirmed,
                (o) => o.orderDate || o.createdAt,
                (o) => o.totalAmount || 0
              )}
              legend1="Doanh thu"
              formatVal={(v) => fMoney(v)}
            />
          </ChartCard>
          <LeaderboardTable
            title="Chứng từ gói đăng ký (Nhấp để mở Bán hàng)"
            barKey="totalNum"
            onRowClick={(r) => jump('sales', 'orders', String(r.orderNumber))}
            columns={[
              { key: 'orderNumber', label: 'Số đơn' },
              { key: 'customer', label: 'Khách hàng' },
              { key: 'sp', label: 'Chuyên viên' },
              { key: 'total', label: 'Giá trị', align: 'right' },
            ]}
            rows={subOrders.map((o) => ({
              orderNumber: o.orderNumber,
              customer: o.customerName,
              sp: o.salespersonName,
              totalNum: o.totalAmount,
              total: fMoney(o.totalAmount),
            }))}
          />
        </div>
      </div>
    );
  }

  // ---------------- CRM ----------------
  if (dashboardId === 'crm_leads' || dashboardId === 'crm_pipeline') {
    const leads = periodLeads;
    const won = leads.filter((l) => l.status === 'won');
    const open = leads.filter((l) => l.status === 'open');
    const lost = leads.filter((l) => l.status === 'lost');
    const decided = won.length + lost.length;
    const closeRate = decided > 0 ? Math.round((won.length / decided) * 100) : 0;
    const expectedSum = open.reduce((s, l) => s + (l.expectedRevenue || 0), 0);
    const closedSum = won.reduce((s, l) => s + (l.expectedRevenue || 0), 0);
    const avgDeal = won.length
      ? closedSum / won.length
      : leads.length
      ? leads.reduce((s, l) => s + (l.expectedRevenue || 0), 0) / leads.length
      : 0;

    const teamStats = new Map<string, { count: number; rev: number }>();
    const spStats = new Map<string, { count: number; rev: number }>();
    const tagStats = new Map<string, number>();
    const sourceStats = new Map<string, { count: number; rev: number }>();
    leads.forEach((l) => {
      const tn = l.teamName || 'Chưa phân đội';
      const tc = teamStats.get(tn) || { count: 0, rev: 0 };
      tc.count += 1;
      tc.rev += l.expectedRevenue || 0;
      teamStats.set(tn, tc);

      const sp = l.salespersonName || 'Chưa phân công';
      const sc = spStats.get(sp) || { count: 0, rev: 0 };
      sc.count += 1;
      sc.rev += l.expectedRevenue || 0;
      spStats.set(sp, sc);

      const src = l.source || 'Không rõ nguồn';
      const sr = sourceStats.get(src) || { count: 0, rev: 0 };
      sr.count += 1;
      sr.rev += l.expectedRevenue || 0;
      sourceStats.set(src, sr);

      (l.tagNames || '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((tag) => tagStats.set(tag, (tagStats.get(tag) || 0) + 1));
    });

    if (dashboardId === 'crm_leads') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <KpiCard compact title="Tỷ lệ chốt (Close Rate)" value={`${closeRate}%`} subtitle={`${won.length} thắng / ${lost.length} mất`} />
            <KpiCard compact title="Giá trị TB / Cơ hội" value={fMoney(avgDeal)} />
            <KpiCard compact title="Doanh thu Đã thắng" value={fMoney(closedSum)} />
            <KpiCard compact title="Tổng cơ hội trong kỳ" value={formatNumber(leads.length)} />
            <KpiCard compact title="Hoạt động đã ghi nhận" value={formatNumber(ctx.crmActivityLogs.length)} />
          </div>

          <ChartCard title="Giá trị cơ hội theo tháng dự kiến chốt">
            <AreaLineChart
              data={groupByMonth(
                leads,
                (l) => l.expectedClosing || l.createdAt,
                (l) => l.expectedRevenue || 0
              )}
              legend1="Doanh thu dự kiến"
              formatVal={(v) => fMoney(v)}
            />
          </ChartCard>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <LeaderboardTable
              title="Phân bổ theo Thẻ (Tags)"
              barKey="count"
              onRowClick={(r) => jump('crm', 'my_pipeline', String(r.tag))}
              columns={[
                { key: 'tag', label: 'Thẻ CRM' },
                { key: 'count', label: 'Số cơ hội', align: 'right' },
              ]}
              rows={Array.from(tagStats.entries()).map(([tag, count]) => ({
                tag,
                count,
              }))}
            />
            <LeaderboardTable
              title="Lý do mất cơ hội (Lost Reasons)"
              barKey="count"
              onRowClick={() => jump('crm', 'config_lost_reasons')}
              columns={[
                { key: 'reason', label: 'Lý do' },
                { key: 'count', label: 'Số lượng', align: 'right' },
              ]}
              rows={ctx.crmLostReasons
                .map((r) => ({
                  reason: r.name,
                  count: lost.filter((l) => l.lostReason === r.name).length,
                }))
                .filter((r) => r.count > 0 || lost.length === 0)}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <LeaderboardTable
              title="Đội ngũ Sales CRM"
              barKey="revNum"
              onRowClick={(r) => jump('crm', 'my_pipeline', String(r.team))}
              columns={[
                { key: 'team', label: 'Đội ngũ' },
                { key: 'count', label: 'Cơ hội', align: 'right' },
                { key: 'rev', label: 'Doanh thu DK', align: 'right' },
              ]}
              rows={Array.from(teamStats.entries()).map(([team, v]) => ({
                team,
                count: v.count,
                revNum: v.rev,
                rev: fMoney(v.rev),
              }))}
            />
            <LeaderboardTable
              title="Chuyên viên Sales CRM"
              barKey="revNum"
              onRowClick={(r) => jump('crm', 'my_pipeline', String(r.sp))}
              columns={[
                { key: 'sp', label: 'Chuyên viên' },
                { key: 'count', label: 'Cơ hội', align: 'right' },
                { key: 'rev', label: 'Doanh thu DK', align: 'right' },
              ]}
              rows={Array.from(spStats.entries()).map(([sp, v]) => ({
                sp,
                count: v.count,
                revNum: v.rev,
                rev: fMoney(v.rev),
              }))}
            />
          </div>
        </div>
      );
    }

    // crm_pipeline
    const stageColors = ['#74C0FC', '#B197FC', '#FFE066', '#8CE99A', '#FFA8A8'];
    const stageFunnel = [...ctx.crmStages]
      .sort((a, b) => a.sequence - b.sequence)
      .map((st, idx) => {
        const matched = leads.filter(
          (l) => l.stageId === st.id || l.stageName === st.name
        );
        const cnt = matched.length;
        const val = matched.reduce((s, l) => s + (l.expectedRevenue || 0), 0);
        return {
          label: st.name,
          count: cnt,
          valueLabel: `${cnt} cơ hội · ${fMoney(val)}`,
          color: stageColors[idx % stageColors.length],
        };
      });

    const sourceTreemap = Array.from(sourceStats.entries()).map(([label, v], idx) => ({
      label,
      valueLabel: fMoney(v.rev),
      weight: Math.max(1, v.rev),
      color: ['#93C5FD', '#8CE99A', '#B197FC', '#FFA8A8', '#FDE047'][idx % 5],
    }));

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <KpiCard title="Dự kiến (Pipeline mở)" value={fMoney(expectedSum)} subtitle={`${open.length} cơ hội đang mở`} />
          <KpiCard title="Đã chốt (Won)" value={fMoney(closedSum)} subtitle={`${won.length} cơ hội đạt`} />
          <KpiCard title="Tổng cơ hội đang theo dõi" value={formatNumber(open.length)} />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <ChartCard title="Top Cơ hội theo doanh thu dự kiến & xác suất %">
            <BarChart
              rotateLabels
              legend1="Doanh thu dự kiến"
              lineLegend="Xác suất %"
              data={[...leads]
                .sort((a, b) => (b.expectedRevenue || 0) - (a.expectedRevenue || 0))
                .slice(0, 8)
                .map((l) => ({
                  label: l.name,
                  value: l.expectedRevenue || 0,
                  lineValue: l.probability || 0,
                }))}
              formatVal={(v) => fMoney(v)}
            />
          </ChartCard>
          <ChartCard title="Phễu quy trình theo giai đoạn thực tế">
            <FunnelChart stages={stageFunnel} />
          </ChartCard>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <LeaderboardTable
            title="Top Cơ hội CRM (Nhấp để mở CRM)"
            barKey="revNum"
            onRowClick={(r) => jump('crm', 'my_pipeline', String(r.name))}
            columns={[
              { key: 'name', label: 'Cơ hội' },
              { key: 'partner', label: 'Khách hàng' },
              { key: 'stage', label: 'Giai đoạn' },
              { key: 'rev', label: 'Doanh thu DK', align: 'right' },
            ]}
            rows={[...leads]
              .sort((a, b) => (b.expectedRevenue || 0) - (a.expectedRevenue || 0))
              .slice(0, 10)
              .map((l) => ({
                name: l.name,
                partner: l.partnerName || l.contactName || '—',
                stage: l.stageName,
                revNum: l.expectedRevenue || 0,
                rev: fMoney(l.expectedRevenue || 0),
              }))}
          />
          <ChartCard title="Nguồn cơ hội (Sources)">
            {sourceTreemap.length === 0 ? (
              <p className="text-xs text-slate-400 py-16 text-center">
                Chưa có cơ hội CRM trong kỳ
              </p>
            ) : (
              <TreemapGrid blocks={sourceTreemap} />
            )}
          </ChartCard>
        </div>
      </div>
    );
  }

  // ---------------- TÀI CHÍNH ----------------
  const custInvs = periodInvoices.filter((i) => i.type === 'customer_invoice');
  const vendBills = periodInvoices.filter((i) => i.type === 'vendor_bill');
  const incomeTotal = custInvs.reduce((s, i) => s + (i.totalAmount || 0), 0);
  const expenseTotal = vendBills.reduce((s, i) => s + (i.totalAmount || 0), 0);
  const receivables = custInvs
    .filter((i) => i.status !== 'paid')
    .reduce((s, i) => s + Math.max(0, (i.totalAmount || 0) - (i.amountPaid || 0)), 0);
  const payables = vendBills
    .filter((i) => i.status !== 'paid')
    .reduce((s, i) => s + Math.max(0, (i.totalAmount || 0) - (i.amountPaid || 0)), 0);
  const collectedCash = custInvs.reduce((s, i) => s + (i.amountPaid || 0), 0);
  const paidCashOut = vendBills.reduce((s, i) => s + (i.amountPaid || 0), 0);

  if (dashboardId === 'fin_accounting') {
    const monthBuckets = new Map<string, { inc: number; exp: number }>();
    periodInvoices.forEach((inv) => {
      const ms = parseRecordDateMs(inv.invoiceDate || inv.createdAt);
      const d = ms ? new Date(ms) : new Date();
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const cur = monthBuckets.get(ym) || { inc: 0, exp: 0 };
      if (inv.type === 'customer_invoice') cur.inc += inv.totalAmount || 0;
      else cur.exp += inv.totalAmount || 0;
      monthBuckets.set(ym, cur);
    });
    const finSeries = Array.from(monthBuckets.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, v]) => {
        const [y, m] = ym.split('-');
        return { label: `T${Number(m)}/${y.slice(2)}`, value: v.inc, value2: v.exp };
      });

    const netCash = collectedCash - paidCashOut;
    const profit = incomeTotal - expenseTotal;
    const invStockVal = ctx.products.reduce(
      (s, p) => s + (p.qtyOnHand || 0) * (p.costPrice || 0),
      0
    );

    const summaryCards = [
      { title: 'Tiền thực thu / chi ròng', val: fMoney(netCash), sub: `Thu: ${fMoney(collectedCash)} · Chi: ${fMoney(paidCashOut)}` },
      { title: 'Chênh lệch Thu - Chi HĐ', val: fMoney(profit), sub: `Doanh thu HĐ: ${fMoney(incomeTotal)}` },
      { title: 'Giá trị hàng tồn kho', val: fMoney(invStockVal), sub: `${ctx.products.length} mã vật tư` },
      { title: 'Bút toán đã ghi sổ', val: formatNumber(periodJournals.length), sub: `Tổng PS: ${fMoney(periodJournals.reduce((s, j) => s + j.amount, 0))}` },
    ];

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard title="Tổng Hóa đơn bán" value={fMoney(incomeTotal)} subtitle={`${custInvs.length} hóa đơn`} />
          <KpiCard title="Phải thu mở (Receivables)" value={fMoney(receivables)} subtitle={`Đã thu ${fMoney(collectedCash)}`} />
          <KpiCard title="Tổng Hóa đơn mua" value={fMoney(expenseTotal)} subtitle={`${vendBills.length} chứng từ mua`} />
          <KpiCard title="Phải trả mở (Payables)" value={fMoney(payables)} subtitle={`Đã trả ${fMoney(paidCashOut)}`} />
        </div>
        <ChartCard title="Biến động Thu - Chi theo hóa đơn thực tế">
          <AreaLineChart
            legend1="Hóa đơn bán (Income)"
            legend2="Hóa đơn mua (Expense)"
            data={finSeries}
            formatVal={(v) => fMoney(v)}
          />
        </ChartCard>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {summaryCards.map((c) => (
            <div key={c.title} className="bg-white border border-slate-200 rounded-lg p-3.5">
              <h4 className="text-xs font-semibold text-teal-700">{c.title}</h4>
              <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{c.val}</p>
              <p className="text-[11px] text-slate-500 mt-1">{c.sub}</p>
            </div>
          ))}
        </div>
        <LeaderboardTable
          title="Bút toán nhật ký gần nhất (Nhấp để mở Kế toán)"
          barKey="amtNum"
          onRowClick={(r) => jump('accounting', 'journals', String(r.entryNumber))}
          columns={[
            { key: 'entryNumber', label: 'Số chứng từ' },
            { key: 'date', label: 'Ngày' },
            { key: 'journal', label: 'Sổ nhật ký' },
            { key: 'ref', label: 'Diễn giải' },
            { key: 'amt', label: 'Số tiền', align: 'right' },
          ]}
          rows={periodJournals.slice(0, 10).map((j) => ({
            entryNumber: j.entryNumber,
            date: j.date,
            journal: j.journal,
            ref: j.reference,
            amtNum: j.amount,
            amt: fMoney(j.amount),
          }))}
        />
      </div>
    );
  }

  if (dashboardId === 'fin_invoicing') {
    const avgInv = custInvs.length ? incomeTotal / custInvs.length : 0;
    const paidRatio = incomeTotal > 0 ? Math.round((collectedCash / incomeTotal) * 100) : 0;

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <KpiCard title="Tổng đã xuất hóa đơn" value={fMoney(incomeTotal)} subtitle={`${custInvs.length} hóa đơn bán`} />
          <KpiCard title="Giá trị TB / Hóa đơn" value={fMoney(avgInv)} />
          <KpiCard title="Tỷ lệ đã thu tiền" value={`${paidRatio}%`} subtitle={`Còn phải thu ${fMoney(receivables)}`} />
        </div>
        <ChartCard title="Giá trị xuất hóa đơn theo tháng">
          <AreaLineChart
            data={groupByMonth(
              custInvs,
              (i) => i.invoiceDate || i.createdAt,
              (i) => i.totalAmount || 0
            )}
            legend1="Giá trị hóa đơn"
            formatVal={(v) => fMoney(v)}
          />
        </ChartCard>
        <LeaderboardTable
          title="Danh sách Hóa đơn bán hàng (Nhấp để mở Kế toán)"
          barKey="amtNum"
          onRowClick={(r) => jump('accounting', 'invoices', String(r.ref))}
          columns={[
            { key: 'ref', label: 'Số hóa đơn' },
            { key: 'source', label: 'Đơn nguồn' },
            { key: 'partner', label: 'Khách hàng' },
            { key: 'status', label: 'Trạng thái' },
            { key: 'date', label: 'Ngày HĐ' },
            { key: 'amt', label: 'Tổng tiền', align: 'right' },
          ]}
          rows={[...custInvs]
            .sort((a, b) => b.totalAmount - a.totalAmount)
            .map((i) => ({
              ref: i.invoiceNumber,
              source: i.sourceOrderNumber || '—',
              partner: i.partnerName,
              status:
                i.status === 'paid'
                  ? 'Đã thanh toán'
                  : i.status === 'posted'
                  ? 'Đã ghi sổ'
                  : 'Nháp',
              date: i.invoiceDate,
              amtNum: i.totalAmount,
              amt: fMoney(i.totalAmount),
            }))}
        />
      </div>
    );
  }

  if (dashboardId === 'fin_ratios') {
    const stockVal = ctx.products.reduce(
      (s, p) => s + (p.qtyOnHand || 0) * (p.costPrice || 0),
      0
    );
    const grossMargin =
      incomeTotal > 0
        ? Math.round(((incomeTotal - expenseTotal * 0.65) / incomeTotal) * 100)
        : 0;
    const netMargin =
      incomeTotal > 0 ? Math.round(((incomeTotal - expenseTotal) / incomeTotal) * 100) : 0;
    const currentAssets = Math.max(0, collectedCash - paidCashOut) + receivables + stockVal;
    const currentLiabilities = Math.max(1, payables);
    const currentRatio = payables > 0 ? currentAssets / currentLiabilities : currentAssets > 0 ? 3 : 0;
    const quickRatio = payables > 0 ? (Math.max(0, collectedCash - paidCashOut) + receivables) / currentLiabilities : 0;
    const debtorDays = incomeTotal > 0 ? Math.round((receivables / incomeTotal) * 365) : 0;
    const payableDays = expenseTotal > 0 ? Math.round((payables / expenseTotal) * 365) : 0;

    const ratios = [
      { title: 'Tỷ lệ thu tiền HĐ bán', valueLabel: incomeTotal > 0 ? `${Math.round((collectedCash / incomeTotal) * 100)}%` : '0%', ratio: incomeTotal > 0 ? collectedCash / incomeTotal : 0, subtitle: 'Thực thu / Tổng hóa đơn bán', benchmark: 'Mục tiêu > 80%', goodHigh: true },
      { title: 'Biên lợi nhuận gộp ước tính', valueLabel: `${grossMargin}%`, ratio: Math.max(0, grossMargin / 100), subtitle: 'Trên cơ sở hóa đơn bán & mua', benchmark: 'Mục tiêu > 35%', goodHigh: true },
      { title: 'Chênh lệch Thu - Chi', valueLabel: `${netMargin}%`, ratio: Math.max(0, (netMargin + 50) / 100), subtitle: '(HĐ bán - HĐ mua) / HĐ bán', benchmark: 'Dương là an toàn', goodHigh: true },
      { title: 'Hệ số thanh toán hiện hành', valueLabel: payables > 0 ? currentRatio.toFixed(2) : 'Không nợ', ratio: Math.min(1, currentRatio / 3), subtitle: '(Tiền + Phải thu + Tồn kho) / Phải trả', benchmark: 'Chuẩn > 1.5', goodHigh: true },
      { title: 'Hệ số thanh toán nhanh', valueLabel: payables > 0 ? quickRatio.toFixed(2) : 'Không nợ', ratio: Math.min(1, quickRatio / 2.5), subtitle: '(Tiền + Phải thu) / Phải trả', benchmark: 'Mục tiêu > 1.0', goodHigh: true },
      { title: 'Vốn lưu động ròng', valueLabel: fMoney(currentAssets - payables), ratio: currentAssets > payables ? 0.78 : 0.25, subtitle: 'Tài sản ngắn hạn - Phải trả mở', benchmark: 'Dương & ổn định', goodHigh: true },
      { title: 'Số ngày thu tiền bình quân', valueLabel: `${debtorDays} ngày`, ratio: Math.min(0.95, debtorDays / 90), subtitle: '(Phải thu / Doanh thu HĐ) × 365', benchmark: 'Tốt < 45 ngày', goodHigh: false },
      { title: 'Số ngày trả tiền NCC', valueLabel: `${payableDays} ngày`, ratio: Math.min(0.95, payableDays / 90), subtitle: '(Phải trả / Chi phí HĐ mua) × 365', benchmark: 'Tối ưu 30 - 60 ngày', goodHigh: true },
    ];
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        {ratios.map((r) => (
          <GaugeDialChart key={r.title} {...r} />
        ))}
      </div>
    );
  }

  // fin_expenses -> Real Vendor Bills & Expense status
  const draftBills = vendBills.filter((b) => b.status === 'draft').reduce((s, b) => s + b.totalAmount, 0);
  const postedBills = vendBills.filter((b) => b.status === 'posted').reduce((s, b) => s + Math.max(0, b.totalAmount - b.amountPaid), 0);
  const paidBills = vendBills.reduce((s, b) => s + b.amountPaid, 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard title="Tổng hóa đơn chi / NCC" value={fMoney(expenseTotal)} subtitle={`${vendBills.length} chứng từ`} />
        <KpiCard title="Nháp (Chờ ghi sổ)" value={fMoney(draftBills)} />
        <KpiCard title="Chờ thanh toán (Posted)" value={fMoney(postedBills)} />
        <KpiCard title="Đã chi trả (Paid)" value={fMoney(paidBills)} />
      </div>
      <ChartCard title="Hóa đơn chi phí & nhà cung cấp theo tháng">
        <BarChart
          legend1="Tổng hóa đơn mua"
          legend2="Đã thanh toán"
          color="#FFA8A8"
          color2="#8CE99A"
          data={groupByMonth(
            vendBills,
            (b) => b.invoiceDate || b.createdAt,
            (b) => b.totalAmount
          ).map((pt, idx) => ({
            label: pt.label,
            value: pt.value,
            value2: vendBills[idx]?.amountPaid || 0,
          }))}
          formatVal={(v) => fMoney(v)}
        />
      </ChartCard>
      <LeaderboardTable
        title="Chi tiết chứng từ chi phí / Hóa đơn NCC (Nhấp để mở Kế toán)"
        barKey="amtNum"
        onRowClick={(r) => jump('accounting', 'invoices', String(r.ref))}
        columns={[
          { key: 'ref', label: 'Số chứng từ' },
          { key: 'partner', label: 'Nhà cung cấp / Đối tác' },
          { key: 'status', label: 'Trạng thái' },
          { key: 'amt', label: 'Số tiền', align: 'right' },
        ]}
        rows={vendBills.map((b) => ({
          ref: b.invoiceNumber,
          partner: b.partnerName,
          status:
            b.status === 'paid'
              ? 'Đã thanh toán'
              : b.status === 'posted'
              ? 'Chờ thanh toán'
              : 'Nháp',
          amtNum: b.totalAmount,
          amt: fMoney(b.totalAmount),
        }))}
      />
    </div>
  );
};
