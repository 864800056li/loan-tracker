// 数据存储
const Storage = {
    get(key) {
        const data = localStorage.getItem(key);
        return data ? JSON.parse(data) : null;
    },
    set(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }
};

// 初始化数据
const initData = () => {
    if (!Storage.get('customers')) {
        Storage.set('customers', []);
    }
};

// 生成唯一ID
const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

// 计算还款计划
const calculateRepaymentSchedule = (customer) => {
    const schedule = [];
    const startDate = new Date(customer.startDate);
    const principal = parseFloat(customer.amount);
    const dailyRate = parseFloat(customer.rate);
    const feeRate = parseFloat(customer.feeRate) / 100;
    const totalDays = parseInt(customer.duration);
    const cycle = customer.cycle;
    const repayType = customer.repayType;
    
    // 扣除手续费后的实际放款金额
    const actualLoan = principal * (1 - feeRate);
    
    let currentDate = new Date(startDate);
    let remainingPrincipal = principal;
    
    // 根据还款方式生成计划
    if (repayType === 'lump-sum') {
        // 到期一次性还本付息
        const endDate = new Date(startDate);
        endDate.setDate(endDate.getDate() + totalDays);
        const interest = principal * dailyRate * totalDays;
        
        schedule.push({
            date: endDate.toISOString().split('T')[0],
            principal: principal,
            interest: interest,
            total: principal + interest,
            remaining: 0
        });
    } else if (repayType === 'interest-first') {
        // 先息后本
        let daysAccumulated = 0;
        
        while (daysAccumulated < totalDays) {
            let daysInPeriod = getDaysInPeriod(cycle);
            
            if (daysAccumulated + daysInPeriod > totalDays) {
                daysInPeriod = totalDays - daysAccumulated;
            }
            
            const interest = principal * dailyRate * daysInPeriod;
            const isLastPayment = daysAccumulated + daysInPeriod >= totalDays;
            
            schedule.push({
                date: currentDate.toISOString().split('T')[0],
                principal: isLastPayment ? principal : 0,
                interest: interest,
                total: interest + (isLastPayment ? principal : 0),
                remaining: isLastPayment ? 0 : principal
            });
            
            daysAccumulated += daysInPeriod;
            currentDate.setDate(currentDate.getDate() + daysInPeriod);
        }
    } else if (repayType === 'equal-principal') {
        // 等额本金
        const numPayments = Math.ceil(totalDays / getDaysInPeriod(cycle));
        const principalPerPayment = principal / numPayments;
        
        for (let i = 0; i < numPayments; i++) {
            let daysInPeriod = getDaysInPeriod(cycle);
            if (i === numPayments - 1) {
                daysInPeriod = totalDays - (i * getDaysInPeriod(cycle));
            }
            
            const interest = remainingPrincipal * dailyRate * daysInPeriod;
            remainingPrincipal -= principalPerPayment;
            
            schedule.push({
                date: currentDate.toISOString().split('T')[0],
                principal: principalPerPayment,
                interest: interest,
                total: principalPerPayment + interest,
                remaining: Math.max(0, remainingPrincipal)
            });
            
            currentDate.setDate(currentDate.getDate() + daysInPeriod);
        }
    } else if (repayType === 'equal-payment') {
        // 等额本息
        const numPayments = Math.ceil(totalDays / getDaysInPeriod(cycle));
        const periodRate = dailyRate * getDaysInPeriod(cycle);
        
        // 每期还款额 = 本金 × 月利率 × (1+月利率)^还款月数 / [(1+月利率)^还款月数 - 1]
        const paymentPerPeriod = principal * (periodRate * Math.pow(1 + periodRate, numPayments)) / 
            (Math.pow(1 + periodRate, numPayments) - 1);
        
        for (let i = 0; i < numPayments; i++) {
            let daysInPeriod = getDaysInPeriod(cycle);
            if (i === numPayments - 1) {
                daysInPeriod = totalDays - (i * getDaysInPeriod(cycle));
            }
            
            const interest = remainingPrincipal * dailyRate * daysInPeriod;
            const principalPayment = paymentPerPeriod - interest;
            remainingPrincipal -= principalPayment;
            
            schedule.push({
                date: currentDate.toISOString().split('T')[0],
                principal: principalPayment,
                interest: interest,
                total: paymentPerPeriod,
                remaining: Math.max(0, remainingPrincipal)
            });
            
            currentDate.setDate(currentDate.getDate() + daysInPeriod);
        }
    } else if (repayType === 'equal-principal-interest') {
        // 等本等息：每期还相同本金 + 相同利息（利息按总本金计算）
        const numPayments = Math.ceil(totalDays / getDaysInPeriod(cycle));
        const principalPerPayment = principal / numPayments;
        const interestPerPeriod = principal * dailyRate * getDaysInPeriod(cycle);
        
        for (let i = 0; i < numPayments; i++) {
            let daysInPeriod = getDaysInPeriod(cycle);
            if (i === numPayments - 1) {
                daysInPeriod = totalDays - (i * getDaysInPeriod(cycle));
            }
            
            remainingPrincipal -= principalPerPayment;
            
            schedule.push({
                date: currentDate.toISOString().split('T')[0],
                principal: principalPerPayment,
                interest: interestPerPeriod,
                total: principalPerPayment + interestPerPeriod,
                remaining: Math.max(0, remainingPrincipal)
            });
            
            currentDate.setDate(currentDate.getDate() + daysInPeriod);
        }
    }
    
    return { schedule, actualLoan };
};

// 获取周期天数
const getDaysInPeriod = (cycle) => {
    switch (cycle) {
        case 'daily': return 1;
        case 'weekly': return 7;
        case 'monthly': return 30;
        default: return 1;
    }
};

// 应用状态
const state = {
    currentDate: new Date(),
    customers: [],
    currentView: 'calendar',
    tempPhotos: {}
};

// 加载数据
const loadData = () => {
    state.customers = Storage.get('customers') || [];
};

// 保存数据
const saveData = () => {
    Storage.set('customers', state.customers);
};

// 渲染日历
const renderCalendar = () => {
    const year = state.currentDate.getFullYear();
    const month = state.currentDate.getMonth();
    
    document.getElementById('current-month').textContent = 
        `${year}年${month + 1}月`;
    
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay();
    
    const calendarDays = document.getElementById('calendar-days');
    calendarDays.innerHTML = '';
    
    // 上个月的日期
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startingDay - 1; i >= 0; i--) {
        const dayCell = createDayCell(prevMonthLastDay - i, true);
        calendarDays.appendChild(dayCell);
    }
    
    // 当月的日期
    const today = new Date().toISOString().split('T')[0];
    const paymentsByDate = getPaymentsByDate(year, month);
    
    for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const payments = paymentsByDate[dateStr] || [];
        const isToday = dateStr === today;
        
        const dayCell = createDayCell(day, false, payments, isToday, dateStr);
        calendarDays.appendChild(dayCell);
    }
    
    // 下个月的日期
    const remainingCells = 42 - (startingDay + daysInMonth);
    for (let day = 1; day <= remainingCells; day++) {
        const dayCell = createDayCell(day, true);
        calendarDays.appendChild(dayCell);
    }
    
    updateTodaySummary();
};

// 创建日期单元格
const createDayCell = (day, isOtherMonth, payments = [], isToday = false, dateStr = '') => {
    const cell = document.createElement('div');
    cell.className = 'day-cell';
    
    if (isOtherMonth) {
        cell.classList.add('other-month');
    }
    if (isToday) {
        cell.classList.add('today');
    }
    if (payments.length > 0) {
        cell.classList.add('has-payment');
    }
    
    const totalAmount = payments.reduce((sum, p) => sum + p.total, 0);
    
    cell.innerHTML = `
        <span class="day-number">${day}</span>
        ${payments.length > 0 ? `
            <span class="day-count">${payments.length}笔</span>
            <span class="day-amount">¥${formatMoney(totalAmount)}</span>
        ` : ''}
    `;
    
    if (dateStr && payments.length > 0) {
        cell.addEventListener('click', () => showDayDetails(dateStr, payments));
    }
    
    return cell;
};

// 获取某月的还款数据
const getPaymentsByDate = (year, month) => {
    const paymentsByDate = {};
    
    state.customers.forEach(customer => {
        if (customer.schedule) {
            customer.schedule.forEach(payment => {
                const paymentDate = new Date(payment.date);
                if (paymentDate.getFullYear() === year && paymentDate.getMonth() === month) {
                    const dateStr = payment.date;
                    if (!paymentsByDate[dateStr]) {
                        paymentsByDate[dateStr] = [];
                    }
                    paymentsByDate[dateStr].push({
                        ...payment,
                        customerName: customer.name,
                        customerPhone: customer.phone
                    });
                }
            });
        }
    });
    
    return paymentsByDate;
};

// 更新今日概览
const updateTodaySummary = () => {
    const today = new Date().toISOString().split('T')[0];
    let count = 0;
    let amount = 0;
    
    state.customers.forEach(customer => {
        if (customer.schedule) {
            const todayPayments = customer.schedule.filter(p => p.date === today);
            count += todayPayments.length;
            amount += todayPayments.reduce((sum, p) => sum + p.total, 0);
        }
    });
    
    document.getElementById('today-count').textContent = count;
    document.getElementById('today-amount').textContent = `¥${formatMoney(amount)}`;
};

// 显示日期详情
const showDayDetails = (dateStr, payments) => {
    const modal = document.getElementById('day-modal');
    document.getElementById('modal-date').textContent = dateStr;
    
    const container = document.getElementById('day-payments');
    container.innerHTML = payments.map(p => `
        <div class="payment-item">
            <div class="payment-info">
                <h4>${p.customerName}</h4>
                <p>${p.customerPhone}</p>
            </div>
            <div class="payment-amount">
                <div class="principal">¥${formatMoney(p.total)}</div>
                <div class="interest">本金 ¥${formatMoney(p.principal)} + 利息 ¥${formatMoney(p.interest)}</div>
            </div>
        </div>
    `).join('');
    
    modal.classList.add('active');
};

// 渲染客户列表
const renderCustomers = () => {
    const container = document.getElementById('customers-list');
    
    if (state.customers.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <p>暂无客户，点击右上角按钮添加</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = state.customers.map(customer => {
        const totalSchedule = customer.schedule || [];
        const remainingAmount = totalSchedule.filter(p => new Date(p.date) >= new Date().setHours(0,0,0,0))
            .reduce((sum, p) => sum + p.total, 0);
        
        return `
            <div class="customer-card" onclick="showCustomerDetail('${customer.id}')">
                <div class="customer-avatar">
                    ${customer.photos?.['idcard-front'] ? 
                        `<img src="${customer.photos['idcard-front']}" alt="头像">` : 
                        `<div class="avatar-placeholder">${customer.name.charAt(0)}</div>`
                    }
                </div>
                <div class="customer-info">
                    <h4>${customer.name}</h4>
                    <p>${customer.phone}</p>
                    <p class="customer-idcard">${customer.idcard || '未填写身份证'}</p>
                </div>
                <div class="customer-amount">
                    <div class="label">借款金额</div>
                    <div class="value">¥${formatMoney(customer.amount)}</div>
                </div>
                <div class="customer-rate">
                    <div class="label">日利率</div>
                    <div class="value">${(customer.rate * 100).toFixed(1)}‰</div>
                </div>
                <div class="customer-status">
                    <span class="status-badge ${remainingAmount > 0 ? 'status-active' : 'status-completed'}">
                        ${remainingAmount > 0 ? '进行中' : '已结清'}
                    </span>
                </div>
                <div class="customer-actions" onclick="event.stopPropagation()">
                    <button class="icon-btn" onclick="deleteCustomer('${customer.id}')" title="删除">🗑️</button>
                </div>
            </div>
        `;
    }).join('');
};

// 显示客户详情
const showCustomerDetail = (customerId) => {
    const customer = state.customers.find(c => c.id === customerId);
    if (!customer) return;
    
    const modal = document.getElementById('customer-detail-modal');
    const content = document.getElementById('customer-detail-content');
    
    const totalSchedule = customer.schedule || [];
    const paidAmount = totalSchedule.filter(p => new Date(p.date) < new Date().setHours(0,0,0,0))
        .reduce((sum, p) => sum + p.total, 0);
    const remainingAmount = totalSchedule.filter(p => new Date(p.date) >= new Date().setHours(0,0,0,0))
        .reduce((sum, p) => sum + p.total, 0);
    
    content.innerHTML = `
        <div class="detail-grid">
            <div class="detail-section">
                <h4>📋 基本信息</h4>
                <div class="detail-row"><span>姓名:</span><span>${customer.name}</span></div>
                <div class="detail-row"><span>手机号:</span><span>${customer.phone}</span></div>
                <div class="detail-row"><span>身份证号:</span><span>${customer.idcard || '-'}</span></div>
                <div class="detail-row"><span>客户类型:</span><span>${customer.type === 'business' ? '企业' : '个人'}</span></div>
            </div>
            
            <div class="detail-section">
                <h4>💰 借款信息</h4>
                <div class="detail-row"><span>借款金额:</span><span class="highlight">¥${formatMoney(customer.amount)}</span></div>
                <div class="detail-row"><span>实际放款:</span><span>¥${formatMoney(customer.actualLoan || customer.amount)}</span></div>
                <div class="detail-row"><span>日利率:</span><span>${(customer.rate * 100).toFixed(1)}‰</span></div>
                <div class="detail-row"><span>手续费率:</span><span>${customer.feeRate}%</span></div>
                <div class="detail-row"><span>借款日期:</span><span>${customer.startDate}</span></div>
                <div class="detail-row"><span>借款期限:</span><span>${customer.duration}天</span></div>
                <div class="detail-row"><span>还款方式:</span><span>${getRepayTypeName(customer.repayType)}</span></div>
            </div>
            
            <div class="detail-section">
                <h4>📍 联系信息</h4>
                <div class="detail-row"><span>家庭住址:</span><span>${customer.address || '-'}</span></div>
                <div class="detail-row"><span>工作单位:</span><span>${customer.company || '-'}</span></div>
                <div class="detail-row"><span>紧急联系人:</span><span>${customer.emergencyName || '-'}</span></div>
                <div class="detail-row"><span>紧急联系电话:</span><span>${customer.emergencyPhone || '-'}</span></div>
            </div>
            
            <div class="detail-section">
                <h4>📊 还款状态</h4>
                <div class="detail-row"><span>应还总额:</span><span class="highlight">¥${formatMoney(totalSchedule.reduce((sum, p) => sum + p.total, 0))}</span></div>
                <div class="detail-row"><span>已还金额:</span><span>¥${formatMoney(paidAmount)}</span></div>
                <div class="detail-row"><span>待还金额:</span><span class="warning">¥${formatMoney(remainingAmount)}</span></div>
            </div>
            
            ${customer.photos ? `
            <div class="detail-section full-width">
                <h4>📷 证件照片</h4>
                <div class="photo-grid">
                    ${customer.photos['idcard-front'] ? `
                        <div class="photo-item">
                            <label>身份证正面</label>
                            <img src="${customer.photos['idcard-front']}" onclick="window.open(this.src)">
                        </div>
                    ` : ''}
                    ${customer.photos['idcard-back'] ? `
                        <div class="photo-item">
                            <label>身份证反面</label>
                            <img src="${customer.photos['idcard-back']}" onclick="window.open(this.src)">
                        </div>
                    ` : ''}
                    ${customer.photos['idcard-hold'] ? `
                        <div class="photo-item">
                            <label>手持身份证</label>
                            <img src="${customer.photos['idcard-hold']}" onclick="window.open(this.src)">
                        </div>
                    ` : ''}
                    ${customer.photos['contract'] ? `
                        <div class="photo-item">
                            <label>借条/合同</label>
                            <img src="${customer.photos['contract']}" onclick="window.open(this.src)">
                        </div>
                    ` : ''}
                </div>
            </div>
            ` : ''}
            
            ${customer.remark ? `
            <div class="detail-section full-width">
                <h4>📝 备注</h4>
                <p class="remark-text">${customer.remark}</p>
            </div>
            ` : ''}
            
            <div class="detail-section full-width">
                <h4>📅 还款计划</h4>
                <div class="schedule-list">
                    ${totalSchedule.map((p, i) => `
                        <div class="schedule-item ${new Date(p.date) < new Date().setHours(0,0,0,0) ? 'paid' : ''}">
                            <span class="schedule-no">第${i + 1}期</span>
                            <span class="schedule-date">${p.date}</span>
                            <span class="schedule-amount">¥${formatMoney(p.total)}</span>
                            <span class="schedule-detail">本金¥${formatMoney(p.principal)} + 利息¥${formatMoney(p.interest)}</span>
                        </div>
                    `).join('')}
                </div>
            </div>
        </div>
    `;
    
    modal.classList.add('active');
};

// 获取还款方式名称
const getRepayTypeName = (type) => {
    const names = {
        'interest-first': '先息后本',
        'equal-principal': '等额本金',
        'equal-payment': '等额本息',
        'equal-principal-interest': '等本等息',
        'lump-sum': '到期一次性还本付息'
    };
    return names[type] || type;
};

// 删除客户
const deleteCustomer = (id) => {
    if (confirm('确定要删除这个客户吗？')) {
        state.customers = state.customers.filter(c => c.id !== id);
        saveData();
        renderCustomers();
        renderCalendar();
        updateStats();
    }
};

// 更新统计
const updateStats = () => {
    let totalLoan = 0;
    let totalPrincipal = 0;
    let totalInterest = 0;
    
    state.customers.forEach(customer => {
        totalLoan += parseFloat(customer.amount);
        if (customer.schedule) {
            const remaining = customer.schedule.filter(p => new Date(p.date) >= new Date().setHours(0,0,0,0));
            totalPrincipal += remaining.reduce((sum, p) => sum + p.principal, 0);
            totalInterest += remaining.reduce((sum, p) => sum + p.interest, 0);
        }
    });
    
    document.getElementById('total-loan').textContent = `¥${formatMoney(totalLoan)}`;
    document.getElementById('total-principal').textContent = `¥${formatMoney(totalPrincipal)}`;
    document.getElementById('total-interest').textContent = `¥${formatMoney(totalInterest)}`;
    document.getElementById('total-customers').textContent = state.customers.length;
};

// 格式化金额
const formatMoney = (amount) => {
    return amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// 切换视图
const switchView = (viewName) => {
    state.currentView = viewName;
    
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    
    document.getElementById(`${viewName}-view`).classList.add('active');
    document.querySelector(`[data-view="${viewName}"]`).classList.add('active');
    
    if (viewName === 'customers') {
        renderCustomers();
    } else if (viewName === 'stats') {
        updateStats();
    }
};

// 照片上传处理
const handlePhotoUpload = (input, type) => {
    const file = input.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        const base64 = e.target.result;
        state.tempPhotos[type] = base64;
        
        const box = input.closest('.photo-upload-box');
        const img = box.querySelector('.photo-img');
        const placeholder = box.querySelector('.photo-placeholder');
        
        img.src = base64;
        img.style.display = 'block';
        placeholder.style.display = 'none';
    };
    reader.readAsDataURL(file);
};

// 桌面通知功能
const NotificationManager = {
    enabled: false,
    checkInterval: null,
    
    async requestPermission() {
        if (!('Notification' in window)) {
            alert('您的浏览器不支持桌面通知');
            return false;
        }
        
        const permission = await Notification.requestPermission();
        return permission === 'granted';
    },
    
    enable() {
        this.requestPermission().then(granted => {
            if (granted) {
                this.enabled = true;
                this.startChecking();
                new Notification('还款提醒已开启', {
                    body: '您将在每天收到还款提醒通知',
                    icon: '💰'
                });
            } else {
                document.getElementById('notification-toggle').checked = false;
                alert('请允许通知权限以启用桌面提醒');
            }
        });
    },
    
    disable() {
        this.enabled = false;
        if (this.checkInterval) {
            clearInterval(this.checkInterval);
            this.checkInterval = null;
        }
    },
    
    startChecking() {
        // 立即检查一次
        this.checkTodayPayments();
        
        // 每小时检查一次
        this.checkInterval = setInterval(() => {
            this.checkTodayPayments();
        }, 60 * 60 * 1000);
        
        // 每天早上9点提醒
        this.scheduleDailyReminder();
    },
    
    checkTodayPayments() {
        const today = new Date().toISOString().split('T')[0];
        let count = 0;
        let amount = 0;
        const customers = [];
        
        state.customers.forEach(customer => {
            if (customer.schedule) {
                const todayPayments = customer.schedule.filter(p => p.date === today);
                if (todayPayments.length > 0) {
                    count += todayPayments.length;
                    amount += todayPayments.reduce((sum, p) => sum + p.total, 0);
                    customers.push(customer.name);
                }
            }
        });
        
        if (count > 0 && this.enabled) {
            new Notification(`今日有 ${count} 笔还款待收`, {
                body: `待收金额: ¥${formatMoney(amount)}\n客户: ${customers.join(', ')}`,
                icon: '💰',
                requireInteraction: true
            });
        }
    },
    
    scheduleDailyReminder() {
        const now = new Date();
        const reminderTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0);
        
        if (reminderTime <= now) {
            reminderTime.setDate(reminderTime.getDate() + 1);
        }
        
        const msUntilReminder = reminderTime - now;
        
        setTimeout(() => {
            if (this.enabled) {
                this.checkTodayPayments();
                this.scheduleDailyReminder();
            }
        }, msUntilReminder);
    }
};

// 事件监听
document.addEventListener('DOMContentLoaded', () => {
    initData();
    loadData();
    renderCalendar();
    
    // 导航切换
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    
    // 月份切换
    document.getElementById('prev-month').addEventListener('click', () => {
        state.currentDate.setMonth(state.currentDate.getMonth() - 1);
        renderCalendar();
    });
    
    document.getElementById('next-month').addEventListener('click', () => {
        state.currentDate.setMonth(state.currentDate.getMonth() + 1);
        renderCalendar();
    });
    
    // 新增客户
    document.getElementById('add-customer-btn').addEventListener('click', () => {
        document.getElementById('customer-modal').classList.add('active');
        document.getElementById('cust-start-date').valueAsDate = new Date();
        state.tempPhotos = {};
    });
    
    // 关闭弹窗
    document.querySelectorAll('.close-btn, #cancel-customer').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.modal').forEach(m => m.classList.remove('active'));
        });
    });
    
    // 点击弹窗外部关闭
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('active');
            }
        });
    });
    
    // 快捷期限选择
    document.querySelectorAll('.quick-durations button').forEach(btn => {
        btn.addEventListener('click', () => {
            document.getElementById('cust-duration').value = btn.dataset.days;
        });
    });
    
    // 照片上传
    document.querySelectorAll('.photo-input').forEach(input => {
        input.addEventListener('change', function() {
            const type = this.closest('.photo-upload-box').dataset.type;
            handlePhotoUpload(this, type);
        });
    });
    
    // 通知开关
    document.getElementById('notification-toggle').addEventListener('change', function() {
        if (this.checked) {
            NotificationManager.enable();
        } else {
            NotificationManager.disable();
        }
    });
    
    // 提交客户表单
    document.getElementById('customer-form').addEventListener('submit', (e) => {
        e.preventDefault();
        
        const customer = {
            id: generateId(),
            name: document.getElementById('cust-name').value,
            phone: document.getElementById('cust-phone').value,
            idcard: document.getElementById('cust-idcard').value,
            type: document.getElementById('cust-type').value,
            amount: document.getElementById('cust-amount').value,
            rate: document.getElementById('cust-rate').value,
            feeRate: document.getElementById('cust-fee-rate').value,
            cycle: document.getElementById('cust-cycle').value,
            startDate: document.getElementById('cust-start-date').value,
            duration: document.getElementById('cust-duration').value,
            repayType: document.getElementById('cust-repay-type').value,
            address: document.getElementById('cust-address').value,
            company: document.getElementById('cust-company').value,
            emergencyName: document.getElementById('cust-emergency-name').value,
            emergencyPhone: document.getElementById('cust-emergency-phone').value,
            remark: document.getElementById('cust-remark').value,
            photos: { ...state.tempPhotos }
        };
        
        const { schedule, actualLoan } = calculateRepaymentSchedule(customer);
        customer.schedule = schedule;
        customer.actualLoan = actualLoan;
        
        state.customers.push(customer);
        saveData();
        
        document.getElementById('customer-modal').classList.remove('active');
        document.getElementById('customer-form').reset();
        
        // 重置照片预览
        document.querySelectorAll('.photo-img').forEach(img => {
            img.style.display = 'none';
            img.src = '';
        });
        document.querySelectorAll('.photo-placeholder').forEach(p => {
            p.style.display = 'block';
        });
        
        renderCalendar();
        updateTodaySummary();
        
        alert(`客户添加成功！\n实际放款金额: ¥${formatMoney(actualLoan)}`);
    });
});