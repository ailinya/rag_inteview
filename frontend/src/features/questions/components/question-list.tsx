import { Tag } from 'antd'
import { questionTypeLabels, type Question } from '../question-bank'

export function QuestionList({ questions }: { questions: Question[] }) {
  return (
    <ol className="question-list">
      {questions.map(question => (
        <li key={question.prompt}>
          <Tag>{questionTypeLabels[question.type]}</Tag> {question.prompt}
          {question.type === 'single-choice' && (
            <ol type="A">
              {question.options.map(option => <li key={option}>{option}</li>)}
            </ol>
          )}
        </li>
      ))}
    </ol>
  )
}
