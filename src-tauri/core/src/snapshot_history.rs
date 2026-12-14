use rusqlite::{params, Connection};
use serde::Serialize;
use std::collections::HashMap;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotSummary {
    id: String, created_at: String, algorithm: String, model: String, model_revision: String,
    layout: String, projection: String, paper_count: i64, topic_count: i64, library_revision: i64,
}

#[derive(Serialize)]
pub struct TopicSummary { id: String, title: String, count: i64 }
#[derive(Serialize)]
pub struct TopicLink { before: String, after: String, relation: String, overlap: f64 }
#[derive(Serialize)]
pub struct TopicFlow { before: String, after: String, shared: i64 }
#[derive(Serialize)]
pub struct SnapshotTopics {
    before: Vec<TopicSummary>,
    after: Vec<TopicSummary>,
    links: Vec<TopicLink>,
    flows: Vec<TopicFlow>,
}
#[derive(Serialize)]
pub struct SharedPaper { id: String, title: Option<String> }
#[derive(Serialize)]
pub struct MemberChange { id: String, title: Option<String>, change: String, corpus: bool }

fn err(e: rusqlite::Error) -> String { e.to_string() }

fn columns(db: &Connection, query: &str) -> Result<Vec<String>, String> {
    let mut stmt = db.prepare(query).map_err(err)?;
    let names = stmt.query_map([], |row| row.get(0)).map_err(err)?.collect::<Result<_, _>>().map_err(err)?;
    Ok(names)
}

pub fn list(db: &Connection, project: &str) -> Result<Vec<SnapshotSummary>, String> {
    let known = columns(db, "SELECT name FROM pragma_table_info('v20_analysis_snapshots')")?;
    if known.is_empty() { return Ok(vec![]); }
    // Legacy snapshots predate the layout, embedding and revision columns.
    let optional = |key: &str, fallback: &str| if known.iter().any(|col| col == key) { key.to_owned() } else { fallback.to_owned() };
    let sql = format!("SELECT id,created_at,algorithm_version,{},{},{},{},paper_count,hotspot_count,{}
        FROM v20_analysis_snapshots WHERE project_id=?1 AND status='ready' ORDER BY created_at DESC,id DESC",
        optional("embedding_model_id","''"),optional("embedding_model_revision","''"),optional("layout_version","'legacy'"),
        optional("projection_version","'legacy'"),optional("library_revision","0"));
    let mut stmt = db.prepare(&sql).map_err(err)?;
    let values = stmt.query_map([project], |r| Ok(SnapshotSummary { id:r.get(0)?,created_at:r.get(1)?,algorithm:r.get(2)?,
        model:r.get(3)?,model_revision:r.get(4)?,layout:r.get(5)?,projection:r.get(6)?,paper_count:r.get(7)?,topic_count:r.get(8)?,library_revision:r.get(9)? }))
        .map_err(err)?.collect::<Result<_,_>>().map_err(err)?;
    Ok(values)
}

fn verify_pair(db: &Connection, project: &str, before: &str, after: &str) -> Result<(), String> {
    let count: i64 = db.query_row("SELECT count(*) FROM v20_analysis_snapshots WHERE project_id=?1 AND id IN (?2,?3) AND status='ready'",
        params![project,before,after], |r| r.get(0)).map_err(err)?;
    if count != 2 { return Err("请选择同一课题内两份不同的已完成快照。".into()); }
    Ok(())
}

fn topics(db: &Connection, project: &str, snapshot: &str) -> Result<Vec<TopicSummary>, String> {
    let mut stmt = db.prepare("SELECT hotspot_id,payload_json,paper_count FROM v20_hotspots
        WHERE project_id=?1 AND snapshot_id=?2 ORDER BY paper_count DESC,hotspot_id").map_err(err)?;
    let rows = stmt.query_map(params![project,snapshot],|r| {
        let id: String = r.get(0)?;
        let payload: serde_json::Value = serde_json::from_str(&r.get::<_,String>(1)?).unwrap_or_default();
        let title = payload["title"].as_str().or_else(|| payload["label"].as_str()).unwrap_or(&id).to_owned();
        Ok(TopicSummary{id,title,count:r.get(2)?})
    }).map_err(err)?.collect::<Result<_,_>>().map_err(err)?;
    Ok(rows)
}

pub fn compare_topics(db: &Connection, project: &str, before: &str, after: &str) -> Result<SnapshotTopics, String> {
    verify_pair(db,project,before,after)?;
    let mut links = vec![];
    if !columns(db,"SELECT name FROM pragma_table_info('v20_hotspot_lineage')")?.is_empty() {
        let mut stmt = db.prepare("SELECT from_hotspot_id,to_hotspot_id,relation_type,member_overlap FROM v20_hotspot_lineage
            WHERE project_id=?1 AND from_snapshot_id=?2 AND to_snapshot_id=?3 ORDER BY from_hotspot_id,member_overlap DESC,to_hotspot_id").map_err(err)?;
        links = stmt.query_map(params![project,before,after],|r| Ok(TopicLink { before:r.get(0)?,after:r.get(1)?,relation:r.get(2)?,overlap:r.get(3)? }))
            .map_err(err)?.collect::<Result<_,_>>().map_err(err)?;
    }
    // Saved lineage records the preferred successor. The membership join also preserves
    // secondary branches and works for non-adjacent snapshots and pre-lineage libraries.
    let mut stmt = db.prepare(
        "SELECT a.hotspot_id,b.hotspot_id,count(*) FROM v20_paper_memberships a
         JOIN v20_paper_memberships b ON b.project_id=a.project_id AND b.paper_id=a.paper_id
         WHERE a.project_id=?1 AND a.snapshot_id=?2 AND b.snapshot_id=?3
         GROUP BY a.hotspot_id,b.hotspot_id ORDER BY count(*) DESC,a.hotspot_id,b.hotspot_id"
    ).map_err(err)?;
    let flows = stmt.query_map(params![project,before,after], |row| Ok(TopicFlow {
        before: row.get(0)?, after: row.get(1)?, shared: row.get(2)?,
    })).map_err(err)?.collect::<Result<_,_>>().map_err(err)?;
    Ok(SnapshotTopics { before: topics(db,project,before)?, after: topics(db,project,after)?, links, flows })
}

pub fn shared_papers(db: &Connection, project: &str, before: &str, after: &str,
    old_topic: &str, new_topic: &str, offset: u32) -> Result<Vec<SharedPaper>, String> {
    verify_pair(db, project, before, after)?;
    let mut stmt = db.prepare(
        "SELECT a.paper_id,p.title FROM v20_paper_memberships a
         JOIN v20_paper_memberships b ON b.project_id=a.project_id AND b.paper_id=a.paper_id
         LEFT JOIN papers p ON p.project_id=a.project_id AND p.id=a.paper_id
         WHERE a.project_id=?1 AND a.snapshot_id=?2 AND b.snapshot_id=?3
           AND a.hotspot_id=?4 AND b.hotspot_id=?5
         ORDER BY a.paper_id LIMIT 25 OFFSET ?6"
    ).map_err(err)?;
    let papers = stmt.query_map(params![project,before,after,old_topic,new_topic,offset], |row| {
        Ok(SharedPaper { id: row.get(0)?, title: row.get(1)? })
    }).map_err(err)?.collect::<Result<_,_>>().map_err(err)?;
    Ok(papers)
}

pub fn member_changes(db: &Connection, project: &str, before: &str, after: &str, old_topic: &str, new_topic: &str) -> Result<Vec<MemberChange>, String> {
    verify_pair(db,project,before,after)?;
    for (snapshot, topic) in [(before,old_topic),(after,new_topic)] {
        if !topic.is_empty() && !db.query_row("SELECT EXISTS(SELECT 1 FROM v20_hotspots WHERE project_id=?1 AND snapshot_id=?2 AND hotspot_id=?3)",
            params![project,snapshot,topic],|r| r.get::<_,bool>(0)).map_err(err)? { return Err("所选主题不属于这份快照。".into()); }
    }
    let mut stmt = db.prepare("SELECT m.snapshot_id,m.hotspot_id,m.paper_id,p.title FROM v20_paper_memberships m
        LEFT JOIN papers p ON p.project_id=m.project_id AND p.id=m.paper_id WHERE m.project_id=?1 AND m.snapshot_id IN (?2,?3)").map_err(err)?;
    let mut membership = HashMap::new();
    let mut cursor = stmt.query(params![project,before,after]).map_err(err)?;
    while let Some(row) = cursor.next().map_err(err)? {
        let snap: String = row.get(0).map_err(err)?;
        let topic: String = row.get(1).map_err(err)?;
        let id: String = row.get(2).map_err(err)?;
        let entry = membership.entry(id).or_insert_with(|| (None, None, None));
        if snap == before { entry.0 = Some(topic); } else { entry.1 = Some(topic); }
        entry.2 = row.get::<_,Option<String>>(3).map_err(err)?;
    }
    let mut changes: Vec<_> = membership.into_iter().filter_map(|(id,(old,new,title))| {
        let was = old.as_ref().is_some_and(|t| old_topic.is_empty() || t == old_topic);
        let now = new.as_ref().is_some_and(|t| new_topic.is_empty() || t == new_topic);
        (was != now).then(|| MemberChange { id,title,change: if now {"added"} else {"removed"}.into(),corpus: old.is_none() || new.is_none() })
    }).collect();
    changes.sort_by(|a,b| a.change.cmp(&b.change).then_with(|| a.id.cmp(&b.id)));
    Ok(changes)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn snapshot_diff_distinguishes_corpus_membership_and_topic_moves() {
        let db=Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE v20_analysis_snapshots(id,project_id,status,created_at,algorithm_version,paper_count,hotspot_count);
            INSERT INTO v20_analysis_snapshots VALUES('a','p','ready','1','v1',2,1),('b','p','ready','2','v2',2,2),('c','other','ready','3','v1',0,0);
            CREATE TABLE v20_hotspots(project_id,snapshot_id,hotspot_id,payload_json,paper_count);
            INSERT INTO v20_hotspots VALUES('p','a','X','{\"title\":\"First\"}',2),('p','b','X','{}',1),('p','b','Y','{}',1);
            CREATE TABLE v20_paper_memberships(project_id,snapshot_id,hotspot_id,paper_id);
            INSERT INTO v20_paper_memberships VALUES('p','a','X','moved'),('p','a','X','gone'),('p','b','Y','moved'),('p','b','X','new');
            CREATE TABLE papers(project_id,id,title);INSERT INTO papers VALUES('p','moved','Moved'),('other','gone','Other project');").unwrap();
        assert_eq!(list(&db,"p").unwrap().len(),2);
        let topics=compare_topics(&db,"p","a","b").unwrap();
        assert_eq!(topics.before[0].title,"First"); assert!(topics.links.is_empty());
        assert_eq!(topics.flows.len(),1);
        assert_eq!(topics.flows[0].shared,1);
        assert_eq!(shared_papers(&db,"p","a","b","X","Y",0).unwrap()[0].id,"moved");
        let all=member_changes(&db,"p","a","b","","").unwrap();
        assert_eq!(all.len(),2);assert!(all.iter().all(|r|r.corpus));
        let x=member_changes(&db,"p","a","b","X","X").unwrap();
        assert_eq!(x.len(),3);
        assert!(x.iter().any(|r| r.id=="moved" && !r.corpus && r.change=="removed"));
        assert!(x.iter().any(|r| r.id=="gone" && r.title.is_none()));
        assert!(member_changes(&db,"p","a","c","","").is_err());
        db.execute_batch("INSERT INTO v20_paper_memberships VALUES
            ('p','a','X','p2'),('p','b','X','p2'),('p','a','Z','p3'),('p','b','Y','p3');").unwrap();
        let branches=compare_topics(&db,"p","a","b").unwrap();
        assert_eq!(branches.flows.iter().filter(|f| f.before=="X").count(),2);
        assert_eq!(branches.flows.iter().filter(|f| f.after=="Y").count(),2);
        assert!(shared_papers(&db,"p","a","b","X","X",0).unwrap()[0].title.is_none());
        assert!(shared_papers(&db,"p","a","c","X","Y",0).is_err());
    }
}
