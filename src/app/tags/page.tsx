import { TopicPage, type TopicParams } from "../topic-page";
export const dynamic = "force-dynamic";
export const metadata = { title: "标签" };
export default function Page(props: TopicParams) {
  return <TopicPage {...props} kind="tags" />;
}
