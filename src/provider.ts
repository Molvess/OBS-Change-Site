import { snapshotSchema, type AcademicProvider, type Snapshot } from './domain'

const demo: Snapshot = {
  student: { name: 'Deniz Yılmaz', initials: 'DY', studentNo: 'DEMO-2026-041', program: 'Bilgisayar Programcılığı (ÇAP: Elektronik Teknolojisi)', school: 'Boğazlıyan Meslek Yüksekokulu', level: 'Ön lisans', status: 'Aktif', admission: '2025 Güz' },
  hasCap: true,
  periods: [
    { id: '2026-guz', label: '2026–2027 Güz', short: 'Güz 2026', semester: '2026–2027 Güz' },
    { id: '2025-bahar', label: '2025–2026 Bahar', short: 'Bahar 2026', semester: '2025–2026 Bahar' },
    { id: '2025-guz', label: '2025–2026 Güz', short: 'Güz 2025', semester: '2025–2026 Güz' },
    { id: '2026-guz-cap', label: '2026–2027 Güz · ÇAP', short: 'Güz 2026 · ÇAP', semester: '2026–2027 Güz', isCap: true },
    { id: '2025-bahar-cap', label: '2025–2026 Bahar · ÇAP', short: 'Bahar 2026 · ÇAP', semester: '2025–2026 Bahar', isCap: true }
  ],
  activePeriodId: '2026-guz',
  courses: [
    { id:'bpr101', code:'BPR101', name:'Programlama Temelleri', instructor:'Öğr. Gör. Anıl Kuş', credits:4, ects:6, color:'teal' },
    { id:'mat101', code:'MAT101', name:'Matematik', instructor:'Öğr. Gör. Meral Şahin', credits:3, ects:4, color:'amber' },
    { id:'bpr103', code:'BPR103', name:'Bilgisayar Donanımı', instructor:'Öğr. Gör. Serhat Bolat', credits:3, ects:4, color:'slate' },
    { id:'bpr231', code:'BPR231', name:'Sistem Analizi ve Tasarımı', instructor:'Öğr. Gör. Ferhat Özeler', credits:3, ects:5, color:'blue' },
    { id:'bpr722', code:'BPR722', name:'Dönem Projesi', instructor:'Öğr. Gör. Ece Elmacı', credits:3, ects:5, color:'violet' },
    { id:'bpr701', code:'BPR701', name:'İleri İnternet Programlama', instructor:'Dr. Öğr. Üyesi Ömer Dağıstanlı', credits:3, ects:5, color:'orange' },
    { id:'bpr710', code:'BPR710', name:'Oyun Tasarımı ve Programlama', instructor:'Öğr. Gör. Ferhat Özeler', credits:3, ects:5, color:'teal' },
    { id:'bpr232', code:'BPR232', name:'Yapay Zekâya Giriş', instructor:'Öğr. Gör. Anıl Kuş', credits:3, ects:4, color:'rose' },
    { id:'ing001', code:'ING001', name:'İngilizce I', instructor:'Öğr. Gör. Serhat Bolat', credits:2, ects:2, color:'slate' },
    { id:'tdl001', code:'TDL001', name:'Türk Dili I', instructor:'Öğr. Gör. Mehmet Ali Kiraz', credits:2, ects:2, color:'amber' },
    { id:'ait001', code:'AIT001', name:'Atatürk İlkeleri ve İnkılap Tarihi I', instructor:'Öğr. Gör. Meral Şahin', credits:2, ects:2, color:'indigo' },
    { id:'bpr112', code:'BPR112', name:'İşletim Sistemleri', instructor:'Öğr. Gör. Ayşe Demir', credits:3, ects:4, color:'blue' },
    { id:'bpr113', code:'BPR113', name:'Yazılım Mimarileri', instructor:'Öğr. Gör. Murat Kaya', credits:2, ects:2, color:'violet' },
    { id:'cap:elk201', code:'ELK201', name:'Analog Elektronik', instructor:'Öğr. Gör. Hakan Yılmaz', credits:3, ects:5, color:'violet' },
    { id:'cap:elk203', code:'ELK203', name:'Sayısal Tasarım', instructor:'Dr. Öğr. Üyesi Selin Arslan', credits:3, ects:4, color:'indigo' },
    { id:'cap:elk205', code:'ELK205', name:'Mikrodenetleyiciler', instructor:'Öğr. Gör. Hakan Yılmaz', credits:3, ects:5, color:'teal' },
    { id:'cap:elk104', code:'ELK104', name:'Devre Analizi II', instructor:'Dr. Öğr. Üyesi Selin Arslan', credits:3, ects:4, color:'violet' },
    { id:'cap:elk106', code:'ELK106', name:'Ölçme Tekniği', instructor:'Öğr. Gör. Kemal Doğan', credits:2, ects:3, color:'indigo' }
  ],
  meetings: [
    {id:'b1',courseId:'bpr112',periodId:'2025-bahar',program:'normal',day:1,start:'09:30',end:'12:15',location:'ED-K1-20',mode:'in-person'},
    {id:'b2',courseId:'bpr113',periodId:'2025-bahar',program:'normal',day:3,start:'13:30',end:'15:15',location:'ED-K1-20',mode:'in-person'},
    {id:'c4',courseId:'cap:elk104',periodId:'2025-bahar',program:'cap',day:2,start:'10:30',end:'12:15',location:'ELK-Lab 1',mode:'in-person'},
    {id:'c5',courseId:'cap:elk106',periodId:'2025-bahar',program:'cap',day:4,start:'13:30',end:'15:15',location:'ELK-Lab 2',mode:'in-person'},
    {id:'m1',courseId:'tdl001',program:'normal',day:1,start:'08:30',end:'10:15',location:null,mode:'online'},
    {id:'m2',courseId:'ait001',program:'normal',day:1,start:'10:30',end:'12:15',location:null,mode:'online'},
    {id:'m3',courseId:'bpr701',program:'normal',day:1,start:'13:30',end:'17:15',location:'ED-K1-20',mode:'in-person'},
    {id:'c1',courseId:'cap:elk201',program:'cap',day:1,start:'13:30',end:'15:15',location:'ELK-Lab 1',mode:'in-person'},
    {id:'m4',courseId:'ing001',program:'normal',day:2,start:'08:30',end:'10:15',location:null,mode:'online'},
    {id:'m5',courseId:'bpr231',program:'normal',day:2,start:'10:30',end:'12:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m6',courseId:'bpr231',program:'normal',day:2,start:'13:30',end:'14:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m7',courseId:'bpr710',program:'normal',day:2,start:'14:30',end:'17:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m8',courseId:'bpr722',program:'normal',day:3,start:'11:30',end:'12:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m9',courseId:'bpr722',program:'normal',day:3,start:'13:30',end:'14:15',location:'ED-K1-20',mode:'in-person'},
    {id:'c2',courseId:'cap:elk203',program:'cap',day:3,start:'14:30',end:'16:15',location:'ELK-Lab 2',mode:'in-person'},
    {id:'m10',courseId:'bpr232',program:'normal',day:4,start:'08:30',end:'11:15',location:'ED-K1-20',mode:'in-person'},
    {id:'c3',courseId:'cap:elk205',program:'cap',day:4,start:'13:30',end:'16:15',location:'ELK-Lab 1',mode:'in-person'},
    {id:'m11',courseId:'bpr722',program:'normal',day:5,start:'09:30',end:'11:15',location:'ED-K1-20',mode:'in-person'}
  ],
  attendance: [
    {courseId:'bpr112',missed:4,allowed:8,total:30,records:[{date:'2026-03-10',hours:2,note:'Yoklama kaydı'},{date:'2026-04-21',hours:2,note:'Yoklama kaydı'}]},
    {courseId:'bpr113',missed:1,allowed:8,total:30,records:[{date:'2026-05-06',hours:1,note:'Yoklama kaydı'}]},
    {courseId:'bpr231',missed:3,allowed:8,total:30,records:[{date:'2026-10-13',hours:2,note:'Yoklama kaydı'},{date:'2026-11-03',hours:1,note:'Yoklama kaydı'}]},
    {courseId:'bpr722',missed:1,allowed:8,total:30,records:[{date:'2026-11-11',hours:1,note:'Yoklama kaydı'}]},
    {courseId:'bpr701',missed:7,allowed:8,total:30,records:[{date:'2026-10-05',hours:4,note:'Yoklama kaydı'},{date:'2026-11-09',hours:3,note:'Yoklama kaydı'}]},
    {courseId:'bpr710',missed:5,allowed:8,total:30,records:[{date:'2026-10-20',hours:3,note:'Yoklama kaydı'},{date:'2026-11-17',hours:2,note:'Yoklama kaydı'}]},
    {courseId:'bpr232',missed:0,allowed:8,total:30,records:[]},
    {courseId:'ing001',missed:1,allowed:6,total:24,records:[{date:'2026-11-10',hours:1,note:'Yoklama kaydı'}]},
    {courseId:'tdl001',missed:3,allowed:4,total:24,records:[{date:'2026-10-14',hours:2,note:'Yoklama kaydı'},{date:'2026-11-18',hours:1,note:'Yoklama kaydı'}]},
    {courseId:'ait001',missed:2,allowed:6,total:24,records:[{date:'2026-10-26',hours:2,note:'Yoklama kaydı'}]},
    {courseId:'cap:elk201',missed:2,allowed:8,total:30,records:[{date:'2026-10-19',hours:2,note:'Yoklama kaydı'}]},
    {courseId:'cap:elk203',missed:0,allowed:8,total:30,records:[]},
    {courseId:'cap:elk205',missed:4,allowed:8,total:30,records:[{date:'2026-10-22',hours:2,note:'Yoklama kaydı'},{date:'2026-11-12',hours:2,note:'Yoklama kaydı'}]},
    {courseId:'cap:elk104',missed:2,allowed:8,total:30,records:[{date:'2026-04-07',hours:2,note:'Yoklama kaydı'}]},
    {courseId:'cap:elk106',missed:1,allowed:6,total:24,records:[{date:'2026-05-14',hours:1,note:'Yoklama kaydı'}]}
  ],
  grades: [
    {courseId:'bpr101',periodId:'2025-guz',score:81,letter:'BB',points:3,publishedAt:'2026-01-22',midterm:74,final:86},
    {courseId:'mat101',periodId:'2025-guz',score:68,letter:'CB',points:2.5,publishedAt:'2026-01-20',midterm:62,final:72},
    {courseId:'bpr103',periodId:'2025-guz',score:87,letter:'BA',points:3.5,publishedAt:'2026-01-19',midterm:83,final:90},
    {courseId:'bpr231',periodId:'2026-guz',score:86,letter:'BA',points:3.5,publishedAt:'2026-11-18',midterm:80,final:90},
    {courseId:'bpr722',periodId:'2026-guz',score:92,letter:'AA',points:4,publishedAt:'2026-11-16',midterm:88,activities:[{label:"Ara Sınav / Vize",score:88},{label:"Ödev",score:96}],inTermScore:92,final:95},
    {courseId:'bpr701',periodId:'2026-guz',score:74,letter:'BB',points:3,publishedAt:'2026-11-14',midterm:70,final:77},
    {courseId:'bpr710',periodId:'2026-guz',score:null,letter:null,points:null,publishedAt:null,midterm:65,final:null},
    {courseId:'bpr232',periodId:'2026-guz',score:78,letter:'BB',points:3,publishedAt:'2026-11-12',midterm:72,final:82},
    {courseId:'ing001',periodId:'2026-guz',score:null,letter:null,points:null,publishedAt:null,midterm:58,final:null},
    {courseId:'tdl001',periodId:'2026-guz',score:null,letter:null,points:null,publishedAt:null,midterm:45,final:null},
    {courseId:'ait001',periodId:'2026-guz',score:null,letter:null,points:null,publishedAt:null,midterm:null,final:null},
    {courseId:'bpr112',periodId:'2025-bahar',score:84,letter:'BA',points:3.5,publishedAt:'2026-06-21',midterm:78,final:88},
    {courseId:'bpr113',periodId:'2025-bahar',score:90,letter:'AA',points:4,publishedAt:'2026-06-21',midterm:84,final:94},
    {courseId:'cap:elk201',periodId:'2026-guz-cap',score:89,letter:'BA',points:3.5,publishedAt:'2026-11-17',midterm:85,final:92},
    {courseId:'cap:elk203',periodId:'2026-guz-cap',score:94,letter:'AA',points:4,publishedAt:'2026-11-15',midterm:90,final:97},
    {courseId:'cap:elk205',periodId:'2026-guz-cap',score:null,letter:null,points:null,publishedAt:null,midterm:78,final:null},
    {courseId:'cap:elk104',periodId:'2025-bahar-cap',score:82,letter:'BB',points:3,publishedAt:'2026-06-19',midterm:76,final:86},
    {courseId:'cap:elk106',periodId:'2025-bahar-cap',score:91,letter:'AA',points:4,publishedAt:'2026-06-18',midterm:88,final:93}
  ],
  exams: [
    {id:'b-e1',courseId:'bpr112',periodId:'2025-bahar',title:'Final',date:'2026-06-09',start:'10:00',end:'11:00',location:'B-204'},
    {id:'b-e2',courseId:'bpr113',periodId:'2025-bahar',title:'Final',date:'2026-06-16',start:'13:30',end:'14:30',location:'B-101'},
    {id:'e1',courseId:'bpr231',title:'Final',date:'2027-01-12',start:'10:00',end:'11:00',location:'B-204'},
    {id:'e2',courseId:'bpr232',title:'Final',date:'2027-01-15',start:'13:30',end:'14:30',location:'B-101'},
    {id:'e3',courseId:'bpr701',title:'Final',date:'2027-01-18',start:'09:00',end:'10:00',location:'Bilgisayar Lab. 2'},
    {id:'e4',courseId:'cap:elk201',title:'ÇAP Final',date:'2027-01-20',start:'14:00',end:'15:00',location:'ELK-Lab 1'},
    {id:'e5',courseId:'bpr710',title:'Proje sunumu',date:'2027-01-22',start:'11:00',end:'12:00',location:null}
  ],
  announcements: [
    {id:'a1',title:'Final sınav takvimi yayımlandı',body:'Güz dönemi final tarihlerinizi Sınavlar sayfasından inceleyebilirsiniz.',date:'2026-11-20',important:true},
    {id:'a2',title:'Ders kayıt kontrolü',body:'Ders kayıtlarınızı öğrenci bilgi sisteminden doğrulamanız önerilir.',date:'2026-11-15',important:false}
  ]
}

export const mockProvider: AcademicProvider = { async getSnapshot() { return snapshotSchema.parse(demo) } }
